from datetime import datetime, timezone
from typing import List, Optional, Dict
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import Property, User, Connection
from app.models.verification import VerificationRequest
from app.services.verification import public_verification
from app.services.rental import assign_locality
from app.models.rental import Tenancy
from app.schemas.schemas import PropertyResponse, PropertyCreate, PropertyUpdate

router = APIRouter(prefix="/properties", tags=["properties"])

OWNER_TYPE = {"owner": "Direct Owner", "broker": "Verified Broker"}


def require_provider(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role not in OWNER_TYPE:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only owners and brokers can manage listings")
    return current_user


def _enquiry_counts(db: Session, property_ids: List[str]) -> Dict[str, int]:
    if not property_ids:
        return {}
    rows = (
        db.query(Connection.property_id, func.count(Connection.id))
        .filter(Connection.property_id.in_(property_ids))
        .group_by(Connection.property_id)
        .all()
    )
    return {pid: n for pid, n in rows}


def _serialize(props: List[Property], db: Session) -> List[PropertyResponse]:
    counts = _enquiry_counts(db, [p.id for p in props])
    # Latest verification request per property -> public, accurate check labels
    latest = {}
    if props:
        for req in (
            db.query(VerificationRequest)
            .filter(VerificationRequest.property_id.in_([p.id for p in props]))
            .order_by(VerificationRequest.created_at.asc())
            .all()
        ):
            latest[req.property_id] = req
    out = []
    for p in props:
        r = PropertyResponse.model_validate(p)
        r.enquiries_count = counts.get(p.id, 0)
        if not r.photos and p.image_src:
            r.photos = [p.image_src]
        r.verification = public_verification(p, latest.get(p.id), p.owner)
        out.append(r)
    return out


def _owned(db: Session, prop_id: str, user: User) -> Property:
    prop = db.query(Property).filter(Property.id == prop_id).first()
    if not prop:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Listing not found")
    if prop.owner_id != user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You can only change your own listings")
    return prop


@router.get("", response_model=List[PropertyResponse])
def get_properties(
    corridor: Optional[str] = Query(None, description="Filter by corridor"),
    db: Session = Depends(get_db),
):
    """Public feed of available listings from all owners and brokers.
    Suspended listings and listings from suspended accounts are hidden."""
    query = (
        db.query(Property)
        .join(User, User.id == Property.owner_id)
        .filter(
            Property.status != "Occupied",
            Property.moderation_status != "suspended",
            User.status != "suspended",
        )
    )
    if corridor and corridor.strip():
        query = query.filter(Property.location.ilike(f"%{corridor.strip()}%"))
    return _serialize(query.order_by(Property.created_at.desc()).all(), db)


@router.get("/mine", response_model=List[PropertyResponse])
def get_my_properties(user: User = Depends(require_provider), db: Session = Depends(get_db)):
    props = db.query(Property).filter(Property.owner_id == user.id).order_by(Property.created_at.desc()).all()
    return _serialize(props, db)


@router.post("", response_model=PropertyResponse, status_code=status.HTTP_201_CREATED)
def create_property(req: PropertyCreate, user: User = Depends(require_provider), db: Session = Depends(get_db)):
    data = req.model_dump()
    photos = [p for p in data.pop("photos") if p]
    prop = Property(
        **data,
        photos=photos,
        image_src=photos[0] if photos else "/flats/old-rajinder-nagar.jpg",
        owner_id=user.id,
        owner_name=user.name,
        owner_type=OWNER_TYPE[user.role],
    )
    assign_locality(db, prop)
    db.add(prop)
    db.commit()
    db.refresh(prop)
    return _serialize([prop], db)[0]


@router.put("/{prop_id}", response_model=PropertyResponse)
def update_property(
    prop_id: str, req: PropertyUpdate, user: User = Depends(require_provider), db: Session = Depends(get_db)
):
    prop = _owned(db, prop_id, user)
    changes = req.model_dump(exclude_unset=True)
    address_changed = "location" in changes and (changes["location"] or "").strip() != (prop.location or "").strip()
    for key, value in changes.items():
        if key == "photos":
            value = [p for p in (value or []) if p]
            prop.image_src = value[0] if value else prop.image_src
        setattr(prop, key, value)
    if address_changed:
        assign_locality(db, prop)
    # A material change (the address) invalidates an earlier review: send it back to the queue.
    if address_changed and prop.verification_status not in ("draft", "rejected", "more_info_required"):
        latest = (
            db.query(VerificationRequest)
            .filter(VerificationRequest.property_id == prop.id)
            .order_by(VerificationRequest.created_at.desc())
            .first()
        )
        if latest is not None:
            latest.status = "submitted"
            latest.round += 1
            latest.submitted_at = datetime.now(timezone.utc)
            latest.decided_at = None
            latest.declared_address = prop.location
            for c in latest.checks:
                if c.check_type in ("ownership_documents", "listing_authority", "physical_inspection"):
                    c.result = "not_started"
            prop.verification_status = "submitted"
    db.commit()
    db.refresh(prop)
    return _serialize([prop], db)[0]


@router.delete("/{prop_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_property(prop_id: str, user: User = Depends(require_provider), db: Session = Depends(get_db)):
    prop = _owned(db, prop_id, user)
    # Listings with tenancy history can't be deleted: that would erase tenants' reviews.
    if db.query(Tenancy).filter(Tenancy.property_id == prop.id, Tenancy.status != "cancelled").first():
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "This listing has tenancy records, so it can't be deleted (tenants' reviews depend on it). "
            "Mark it Occupied to hide it from relocators instead.",
        )
    # Keep enquiry connections (and their chats) but detach them from the deleted listing
    db.query(Connection).filter(Connection.property_id == prop.id).update({Connection.property_id: None})
    db.delete(prop)
    db.commit()
