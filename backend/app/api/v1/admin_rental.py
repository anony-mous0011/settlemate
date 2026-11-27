"""
Admin "Rental Trust" API: review moderation, responses, tenancy verification/disputes, localities.
Every route requires the admin role (router-level). Every decision writes an audit row
in the same transaction, with a mandatory reason.
"""
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session, object_session

from app.core import audit
from app.core.database import get_db
from app.core.security import require_admin
from app.models.models import Property, User
from app.models.rental import Locality, Review, ReviewPhoto, ReviewResponse, Tenancy
from app.models.verification import Report
from app.services import rental as svc
from app.api.v1 import agreements as agreements_api

router = APIRouter(prefix="/admin/rental", tags=["admin-rental"], dependencies=[Depends(require_admin)])


class ReasonIn(BaseModel):
    reason: str = Field(..., min_length=3, max_length=2000)


class LocalityIn(BaseModel):
    slug: str = Field(..., pattern=r"^[a-z0-9-]{2,80}$")
    name: str = Field(..., min_length=2, max_length=120)
    city: str = Field(..., min_length=2, max_length=80)
    state_code: str = Field(..., min_length=2, max_length=4)
    keywords: list[str] = Field(default_factory=list)
    is_active: bool = True


class MapIn(BaseModel):
    locality_id: Optional[str] = None
    reason: str = Field(..., min_length=3, max_length=500)


def admin_user(user: User = Depends(require_admin)) -> User:
    return user


def person(u: Optional[User]) -> Optional[dict]:
    if not u:
        return None
    return {"id": u.id, "name": u.name, "email": u.email, "role": u.role, "identity_status": u.identity_status,
            "status": u.status}


# ---------- overview ----------
@router.get("/overview")
def overview(db: Session = Depends(get_db)):
    def c(q):
        return q.scalar() or 0
    return {
        "reviews_pending": c(db.query(func.count(Review.id)).filter(Review.status == "pending")),
        "photos_pending": c(db.query(func.count(ReviewPhoto.id)).join(Review, Review.id == ReviewPhoto.review_id).filter(
            ReviewPhoto.status == "pending", Review.status.in_(("pending", "published", "hidden")))),
        "reviews_published": c(db.query(func.count(Review.id)).filter(Review.status == "published")),
        "reviews_hidden": c(db.query(func.count(Review.id)).filter(Review.status.in_(("hidden", "removed")))),
        "review_reports_open": c(db.query(func.count(Report.id)).filter(
            Report.target_type.in_(("review", "review_response")), Report.status.in_(("open", "reviewing")))),
        "disputes_open": c(db.query(func.count(Report.id)).filter(
            Report.category == "dispute", Report.status.in_(("open", "reviewing")))),
        "tenancies_active": c(db.query(func.count(Tenancy.id)).filter(Tenancy.status == "active")),
        "tenancies_disputed": c(db.query(func.count(Tenancy.id)).filter(Tenancy.status == "disputed")),
        "tenancies_proposed": c(db.query(func.count(Tenancy.id)).filter(Tenancy.status == "proposed")),
        "listings_unmapped": c(db.query(func.count(Property.id)).filter(Property.locality_id.is_(None))),
    }


# ---------- reviews ----------
def review_admin(db: Session, r: Review) -> dict:
    t = r.tenancy
    open_reports = db.query(func.count(Report.id)).filter(
        Report.target_type == "review", Report.target_id == r.id, Report.status.in_(("open", "reviewing"))
    ).scalar()
    subject_label = None
    if r.subject_type == "property":
        subject_label = (t.property_snapshot or {}).get("title") if t else None
    elif r.subject_type == "locality":
        loc = db.query(Locality).filter(Locality.id == r.subject_id).first()
        subject_label = loc.name if loc else None
    else:
        u = db.query(User).filter(User.id == r.subject_id).first()
        subject_label = u.name if u else None
    return {
        **svc.public_review(r),
        "status": r.status,
        "hold_reason": r.hold_reason,
        "subject_label": subject_label,
        "author": person(r.author),  # admins see who wrote it; the public never does
        "tenancy": {
            "id": t.id, "status": t.status, "move_in_month": t.move_in_month, "move_out_month": t.move_out_month,
            "admin_verified": t.admin_verified, "provider": person(t.provider),
        } if t else None,
        "open_reports": open_reports,
        "all_photos": [{"id": p.id, "status": p.status} for p in (r.photos or [])],
        "response_id": r.response.id if r.response else None,
        "response_status": r.response.status if r.response else None,
        "created_at": r.created_at,
    }


@router.get("/reviews")
def list_reviews(
    status_filter: Optional[str] = Query(None, alias="status"),
    subject_type: Optional[Literal["property", "locality", "owner", "broker"]] = None,
    reported: bool = False,
    photos_pending: bool = False,
    db: Session = Depends(get_db),
):
    q = db.query(Review).filter(Review.status != "withdrawn")
    if status_filter:
        q = q.filter(Review.status == status_filter)
    if subject_type:
        q = q.filter(Review.subject_type == subject_type)
    if reported:
        ids = [r[0] for r in db.query(Report.target_id).filter(
            Report.target_type == "review", Report.status.in_(("open", "reviewing"))).all()]
        q = q.filter(Review.id.in_(ids or [""]))
    if photos_pending:
        q = q.filter(Review.photos.any(ReviewPhoto.status == "pending"))
    return [review_admin(db, r) for r in q.order_by(Review.created_at.desc()).all()]


REVIEW_TRANSITIONS = {
    "publish": (("pending",), "published"),
    "hide": (("published", "pending"), "hidden"),
    "restore": (("hidden",), "published"),
    "remove": (("pending", "published", "hidden"), "removed"),
}


@router.post("/reviews/{review_id}/{action}")
def moderate_review(review_id: str, action: Literal["publish", "hide", "restore", "remove"], body: ReasonIn,
                    admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    r = db.query(Review).filter(Review.id == review_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Review not found")
    allowed, target = REVIEW_TRANSITIONS[action]
    if r.status not in allowed:
        svc.bad(f"Can't {action} a review that is {r.status}.", 409)
    before = {"status": r.status}
    r.status = target
    if target == "published":
        r.published_at = r.published_at or svc.now()
        r.hold_reason = None
    audit.record(db, admin, f"review.{action}", "review", r.id, before=before,
                 after={"status": target, "subject_type": r.subject_type}, reason=body.reason.strip())
    db.commit()
    return review_admin(db, r)


@router.post("/responses/{response_id}/{action}")
def moderate_response(response_id: str, action: Literal["hide", "restore"], body: ReasonIn,
                      admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    resp = db.query(ReviewResponse).filter(ReviewResponse.id == response_id).first()
    if not resp:
        raise HTTPException(status_code=404, detail="Response not found")
    target = "hidden" if action == "hide" else "published"
    if resp.status == target:
        svc.bad(f"Response is already {target}.", 409)
    before = {"status": resp.status}
    resp.status = target
    audit.record(db, admin, f"review_response.{action}", "review_response", resp.id, before=before,
                 after={"status": target}, reason=body.reason.strip())
    db.commit()
    return review_admin(db, resp.review)


# ---------- tenancies ----------
def tenancy_admin(t: Tenancy) -> dict:
    return {
        "id": t.id, "property_id": t.property_id, "property": t.property_snapshot, "status": t.status,
        "move_in_month": t.move_in_month, "move_out_month": t.move_out_month,
        "provider": person(t.provider), "provider_role": t.provider_role,
        "provider_confirmed": t.provider_confirmed_at is not None,
        "tenants": [{**(person(x.user) or {}), "confirmed": x.confirmed_at is not None} for x in t.tenants],
        "admin_verified": t.admin_verified, "dispute_reason": t.dispute_reason,
        "status_before_dispute": t.status_before_dispute, "created_at": t.created_at,
        # Rent agreements a participant shared as evidence (file opens via /agreements/{id}/file)
        "evidence": [{**e, "uploaded_by_name": next((p["name"] for p in [person(t.provider)] + [person(x.user) for x in t.tenants]
                                                      if p and p["id"] == e["uploaded_by"]), "Participant")}
                     for e in agreements_api.evidence_for_admin(object_session(t), t)],
    }


@router.get("/tenancies")
def list_tenancies(status_filter: Optional[str] = Query(None, alias="status"), db: Session = Depends(get_db)):
    q = db.query(Tenancy)
    if status_filter:
        q = q.filter(Tenancy.status == status_filter)
    return [tenancy_admin(t) for t in q.order_by(Tenancy.created_at.desc()).all()]


@router.post("/tenancies/{tenancy_id}/{action}")
def act_on_tenancy(tenancy_id: str, action: Literal["verify", "unverify", "reinstate", "cancel"], body: ReasonIn,
                   admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    t = db.query(Tenancy).filter(Tenancy.id == tenancy_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Tenancy not found")
    before = {"status": t.status, "admin_verified": t.admin_verified}
    if action == "verify":
        if t.status not in ("active", "ended"):
            svc.bad("Only an active or ended tenancy can be verified.", 409)
        t.admin_verified, t.admin_verified_by, t.admin_verified_at = True, admin.id, svc.now()
    elif action == "unverify":
        t.admin_verified, t.admin_verified_by, t.admin_verified_at = False, None, None
    elif action == "reinstate":
        if t.status != "disputed":
            svc.bad("Only a disputed tenancy can be reinstated.", 409)
        t.status = t.status_before_dispute or "active"
    elif action == "cancel":
        if t.status == "cancelled":
            svc.bad("Already cancelled.", 409)
        t.status = "cancelled"
        # Reviews that depended on a tenancy found to be invalid are hidden (not deleted)
        for r in db.query(Review).filter(Review.tenancy_id == t.id, Review.status.in_(("pending", "published"))).all():
            r.status = "hidden"
            audit.record(db, admin, "review.hide", "review", r.id, before={"status": "published"},
                         after={"status": "hidden"}, reason=f"Tenancy cancelled: {body.reason.strip()}")
    # Keep each review's "verified tenancy" label in step with the evidence
    for r in db.query(Review).filter(Review.tenancy_id == t.id).all():
        r.verified_tenancy = svc.verified_tenancy(t, r.author)
    if action in ("verify", "unverify", "cancel"):
        agreements_api.after_admin_decision(db, t)
    audit.record(db, admin, f"tenancy.{action}", "tenancy", t.id, before=before,
                 after={"status": t.status, "admin_verified": t.admin_verified}, reason=body.reason.strip())
    db.commit()
    return tenancy_admin(t)


# ---------- localities ----------
@router.get("/localities")
def admin_localities(db: Session = Depends(get_db)):
    locs = db.query(Locality).order_by(Locality.name).all()
    counts = dict(db.query(Property.locality_id, func.count(Property.id)).group_by(Property.locality_id).all())
    unmapped = db.query(Property).filter(Property.locality_id.is_(None)).all()
    return {
        "localities": [{"id": l.id, "slug": l.slug, "name": l.name, "city": l.city, "state_code": l.state_code,
                        "keywords": l.keywords, "is_active": l.is_active, "listings": counts.get(l.id, 0)} for l in locs],
        "unmapped_listings": [{"id": p.id, "title": p.title, "location": p.location, "owner_name": p.owner_name}
                              for p in unmapped],
    }


@router.post("/localities")
def create_locality(body: LocalityIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    if db.query(Locality).filter(Locality.slug == body.slug).first():
        svc.bad("A locality with this slug already exists.", 409)
    l = Locality(slug=body.slug, name=body.name.strip(), city=body.city.strip(),
                 state_code=body.state_code.strip().upper(),
                 keywords=[k.strip().lower() for k in body.keywords if k.strip()], is_active=body.is_active)
    db.add(l)
    db.flush()
    audit.record(db, admin, "locality.create", "locality", l.id, after={"name": l.name, "slug": l.slug})
    db.commit()
    return {"id": l.id}


@router.post("/properties/{property_id}/locality")
def map_property(property_id: str, body: MapIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    p = db.query(Property).filter(Property.id == property_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Listing not found")
    if body.locality_id and not db.query(Locality).filter(Locality.id == body.locality_id).first():
        raise HTTPException(status_code=404, detail="Locality not found")
    before = {"locality_id": p.locality_id}
    p.locality_id = body.locality_id
    audit.record(db, admin, "property.map_locality", "property", p.id, before=before,
                 after={"locality_id": p.locality_id}, reason=body.reason.strip())
    db.commit()
    return {"id": p.id, "locality_id": p.locality_id}


@router.post("/review-photos/{photo_id}/{action}")
def moderate_photo(photo_id: str, action: Literal["approve", "reject"], body: ReasonIn,
                   admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    p = db.query(ReviewPhoto).filter(ReviewPhoto.id == photo_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Photo not found")
    target = "approved" if action == "approve" else "rejected"
    before = {"status": p.status}
    p.status = target
    audit.record(db, admin, f"review_photo.{action}", "review", p.review_id, before=before,
                 after={"photo": p.id, "status": target}, reason=body.reason.strip())
    db.commit()
    return review_admin(db, p.review)
