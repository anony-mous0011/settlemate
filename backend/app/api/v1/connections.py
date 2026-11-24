from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import User, Connection, Property
from app.schemas.schemas import ConnectionCreate, ConnectionUpdate, ConnectionResponse
from app.api.v1.matches import compute_initials

router = APIRouter(prefix="/connections", tags=["connections"])

ROLE_LABELS = {"owner": "Property Owner", "broker": "Verified Broker", "relocator": "Relocator"}


def find_connection(db: Session, user_a: str, user_b: str) -> Optional[Connection]:
    """The single connection between two users, in either direction."""
    return db.query(Connection).filter(
        or_(
            and_(Connection.from_user_id == user_a, Connection.to_user_id == user_b),
            and_(Connection.from_user_id == user_b, Connection.to_user_id == user_a),
        )
    ).first()


def are_connected(db: Session, user_a: str, user_b: str) -> bool:
    conn = find_connection(db, user_a, user_b)
    return bool(conn and conn.status == "accepted")


def _describe(u: Optional[User]):
    """(occupation, location) shown on a connection card for this user."""
    if not u:
        return None, None
    if u.role in ("owner", "broker"):
        prof = u.provider_profile or {}
        occupation = prof.get("agencyName") or ROLE_LABELS[u.role]
        corridors = prof.get("corridors") or []
        location = ", ".join(corridors[:2]) if corridors else "Delhi NCR"
        return occupation, location
    pref, det = u.move_preference, u.detailed_profile
    occupation = det.occupation if det and det.occupation else ROLE_LABELS["relocator"]
    location = pref.corridor if pref else "Old Rajinder Nagar"
    return occupation, location


def build_connection_response(conn: Connection, current_user_id: str) -> ConnectionResponse:
    # Privacy rule: phone numbers are only shared once the connection is accepted
    is_accepted = conn.status == "accepted"
    from_u, to_u = conn.from_user, conn.to_user
    from_occ, from_loc = _describe(from_u)
    to_occ, to_loc = _describe(to_u)

    return ConnectionResponse(
        id=conn.id,
        from_user_id=conn.from_user_id,
        from_user_name=from_u.name if from_u else "Unknown",
        from_user_email=from_u.email if from_u else None,
        from_user_initials=compute_initials(from_u.name) if from_u else "SM",
        from_user_occupation=from_occ,
        from_user_location=from_loc,
        from_user_phone=from_u.phone if (is_accepted and from_u) else None,
        from_user_role=from_u.role if from_u else None,
        from_user_identity_verified=bool(from_u and from_u.identity_status == "verified"),
        to_user_id=conn.to_user_id,
        to_user_name=to_u.name if to_u else "Unknown",
        to_user_email=to_u.email if to_u else None,
        to_user_initials=compute_initials(to_u.name) if to_u else "SM",
        to_user_occupation=to_occ,
        to_user_location=to_loc,
        to_user_phone=to_u.phone if (is_accepted and to_u) else None,
        to_user_role=to_u.role if to_u else None,
        to_user_identity_verified=bool(to_u and to_u.identity_status == "verified"),
        property_id=conn.property_id,
        property_title=conn.property.title if conn.property else None,
        status=conn.status,
        note=conn.note,
        created_at=conn.created_at,
    )


@router.post("", response_model=ConnectionResponse)
def send_connection_request(
    req: ConnectionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if req.to_user_id == current_user.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You cannot connect with yourself")

    target = db.query(User).filter(User.id == req.to_user_id).first()
    if not target or target.status == "suspended":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "That user isn't available")
    if target.role == "admin" or current_user.role == "admin":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Administrators don't use connections")

    # Relocator <-> relocator (flatmates) and relocator <-> owner/broker are allowed.
    # Owners and brokers don't connect with each other.
    if current_user.role != "relocator" and target.role != "relocator":
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Owners and brokers can only connect with relocators",
        )

    prop = None
    if req.property_id:
        prop = db.query(Property).filter(Property.id == req.property_id).first()
        if not prop or prop.moderation_status == "suspended":
            raise HTTPException(status.HTTP_404_NOT_FOUND, "That listing is no longer available")
        if prop.owner_id not in (current_user.id, target.id):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "That listing doesn't belong to this user")

    note = req.note.strip() if req.note and req.note.strip() else None
    existing = find_connection(db, current_user.id, req.to_user_id)

    if existing:
        if existing.status == "declined":
            # Allow a fresh attempt after a decline: re-open it from the current sender.
            existing.from_user_id = current_user.id
            existing.to_user_id = req.to_user_id
            existing.status = "pending"
            existing.note = note
            existing.property_id = prop.id if prop else None
            db.commit()
            db.refresh(existing)
        elif existing.status == "pending" and existing.to_user_id == current_user.id:
            # They already asked us -> sending back counts as accepting.
            existing.status = "accepted"
            db.commit()
            db.refresh(existing)
        elif prop and not existing.property_id:
            existing.property_id = prop.id
            db.commit()
            db.refresh(existing)
        return build_connection_response(existing, current_user.id)

    conn = Connection(
        from_user_id=current_user.id,
        to_user_id=req.to_user_id,
        status="pending",
        note=note,
        property_id=prop.id if prop else None,
    )
    db.add(conn)
    db.commit()
    db.refresh(conn)
    return build_connection_response(conn, current_user.id)


@router.get("", response_model=List[ConnectionResponse])
def get_my_connections(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    connections = db.query(Connection).filter(
        or_(Connection.from_user_id == current_user.id, Connection.to_user_id == current_user.id)
    ).order_by(Connection.created_at.desc()).all()
    return [build_connection_response(c, current_user.id) for c in connections]


@router.patch("/{id}", response_model=ConnectionResponse)
def respond_connection_request(
    id: str,
    req: ConnectionUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conn = db.query(Connection).filter(Connection.id == id).first()
    if not conn:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Connection request not found")

    # Only the recipient can accept or decline
    if conn.to_user_id != current_user.id:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Only the recipient of a connection request can accept or decline it",
        )

    conn.status = req.status
    db.commit()
    db.refresh(conn)
    return build_connection_response(conn, current_user.id)
