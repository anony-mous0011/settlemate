"""
Reviews of properties, localities, owners and brokers, plus owner/broker responses.
Eligibility comes from confirmed tenancies (services/rental.py). Public endpoints are anonymised.
"""
from datetime import timedelta
from typing import Dict, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core import storage
from app.core.security import get_current_user, get_current_user_optional
from app.models.models import Property, User
from app.models.rental import Locality, Review, ReviewPhoto, ReviewResponse, Tenancy, TenancyTenant
from app.services import rental as svc

router = APIRouter(tags=["reviews"])

Subject = Literal["property", "locality", "owner", "broker"]


class ReviewIn(BaseModel):
    tenancy_id: str
    subject_type: Subject
    overall_rating: int = Field(..., ge=1, le=5)
    category_ratings: Dict[str, Optional[int]] = Field(default_factory=dict)
    body: str = Field(..., min_length=30, max_length=3000)
    move_in_note: Optional[str] = Field(default=None, max_length=1000)
    move_out_note: Optional[str] = Field(default=None, max_length=1000)
    display_name_mode: Literal["anonymous", "first_name"] = "anonymous"


class ReviewEditIn(BaseModel):
    overall_rating: Optional[int] = Field(default=None, ge=1, le=5)
    category_ratings: Optional[Dict[str, Optional[int]]] = None
    body: Optional[str] = Field(default=None, min_length=30, max_length=3000)
    move_in_note: Optional[str] = Field(default=None, max_length=1000)
    move_out_note: Optional[str] = Field(default=None, max_length=1000)
    display_name_mode: Optional[Literal["anonymous", "first_name"]] = None


class ResponseIn(BaseModel):
    body: str = Field(..., min_length=10, max_length=1500)


def own_review(db: Session, review_id: str, user: User) -> Review:
    r = db.query(Review).filter(Review.id == review_id).first()
    if not r or r.author_id != user.id:
        raise HTTPException(status_code=404, detail="Review not found")
    return r


def author_view(r: Review) -> dict:
    return {
        **svc.public_review(r),
        "tenancy_id": r.tenancy_id,
        "subject_id": r.subject_id,
        "status": r.status,
        "hold_reason": r.hold_reason,
        "display_name_mode": r.display_name_mode,
        "can_edit": r.status in ("pending", "published") and svc.now() < svc.aware(r.edit_deadline),
        "edit_deadline": r.edit_deadline,
        # The author sees every photo with its moderation status
        "photos": [{"id": p.id, "status": p.status} for p in (r.photos or [])],
    }


def apply_status(r: Review, author: User) -> None:
    reason = svc.hold_reason(author, r.body, r.move_in_note, r.move_out_note)
    r.hold_reason = reason
    if reason:
        r.status = "pending"
    else:
        r.status = "published"
        r.published_at = r.published_at or svc.now()


# ---------- writing reviews ----------
@router.get("/reviews/eligibility")
def my_eligibility(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(Tenancy).join(TenancyTenant).filter(TenancyTenant.user_id == user.id).all()
    return [
        {"tenancy_id": t.id, "property": t.property_snapshot, "status": t.status,
         "move_in_month": t.move_in_month, "move_out_month": t.move_out_month,
         "provider": {"name": t.provider.name if t.provider else "—", "role": t.provider_role},
         **svc.eligibility(db, t, user)}
        for t in rows if t.status != "cancelled"
    ]


@router.post("/reviews", status_code=status.HTTP_201_CREATED)
def create_review(body: ReviewIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    t = db.query(Tenancy).filter(Tenancy.id == body.tenancy_id).first()
    if not t or svc.tenant_row(t, user.id) is None:
        raise HTTPException(status_code=404, detail="Tenancy not found")
    elig = svc.eligibility(db, t, user)
    if not elig["can_review"]:
        raise HTTPException(status_code=403, detail=elig["reason"])
    subject = next((s for s in elig["subjects"] if s["subject_type"] == body.subject_type), None)
    if subject is None:
        svc.bad("You can't review that for this tenancy.")
    if subject["review_id"]:
        svc.bad("You've already reviewed this for this tenancy. You can edit your review instead.",
                status.HTTP_409_CONFLICT)
    cats = svc.validate_ratings(body.subject_type, body.overall_rating, body.category_ratings)
    r = Review(
        tenancy_id=t.id, author_id=user.id, subject_type=body.subject_type, subject_id=subject["subject_id"],
        overall_rating=body.overall_rating, category_ratings=cats, body=body.body.strip(),
        move_in_note=(body.move_in_note or "").strip() or None if body.subject_type == "property" else None,
        move_out_note=(body.move_out_note or "").strip() or None if body.subject_type == "property" else None,
        display_name_mode=body.display_name_mode,
        verified_tenancy=svc.verified_tenancy(t, user),
        edit_deadline=svc.now() + timedelta(days=svc.EDIT_WINDOW_DAYS),
    )
    r.author = user
    apply_status(r, user)
    db.add(r)
    db.commit()
    db.refresh(r)
    return author_view(r)


@router.get("/reviews/mine")
def my_reviews(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(Review).filter(Review.author_id == user.id).order_by(Review.created_at.desc()).all()
    return [author_view(r) for r in rows if r.status != "withdrawn"]


@router.put("/reviews/{review_id}")
def edit_review(review_id: str, body: ReviewEditIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    r = own_review(db, review_id, user)
    if r.status not in ("pending", "published"):
        svc.bad("This review can't be edited.", status.HTTP_409_CONFLICT)
    if svc.now() >= svc.aware(r.edit_deadline):
        svc.bad("The 14-day edit window for this review has closed.", status.HTTP_409_CONFLICT)
    data = body.model_dump(exclude_unset=True)
    overall = data.get("overall_rating", r.overall_rating)
    cats = data.get("category_ratings", r.category_ratings)
    r.category_ratings = svc.validate_ratings(r.subject_type, overall, cats)
    r.overall_rating = overall
    if "body" in data:
        r.body = data["body"].strip()
    if r.subject_type == "property":
        for k in ("move_in_note", "move_out_note"):
            if k in data:
                setattr(r, k, (data[k] or "").strip() or None)
    if "display_name_mode" in data:
        r.display_name_mode = data["display_name_mode"]
    r.edited_at = svc.now()
    apply_status(r, user)
    db.commit()
    db.refresh(r)
    return author_view(r)


@router.delete("/reviews/{review_id}")
def withdraw_review(review_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """The author can always take their own review down."""
    r = own_review(db, review_id, user)
    r.status = "withdrawn"
    db.commit()
    return {"id": r.id, "status": r.status}


# ---------- public reading ----------
def published(db: Session, subject_type: str, subject_id: str):
    return (
        db.query(Review)
        .filter(Review.subject_type == subject_type, Review.subject_id == subject_id, Review.status == "published")
        .order_by(Review.published_at.desc())
        .all()
    )


@router.get("/reviews")
def list_reviews(subject_type: Subject, subject_id: str = Query(..., min_length=1), db: Session = Depends(get_db)):
    rows = published(db, subject_type, subject_id)
    return {"summary": svc.summary(rows, subject_type), "reviews": [svc.public_review(r) for r in rows]}


@router.get("/reviews/summaries")
def property_summaries(property_ids: str = Query(..., description="Comma-separated property ids"),
                       db: Session = Depends(get_db)):
    """Rating summaries for many listings at once (Places page)."""
    ids = [i for i in property_ids.split(",") if i][:100]
    rows = db.query(Review).filter(Review.subject_type == "property", Review.subject_id.in_(ids),
                                   Review.status == "published").all()
    by_id: Dict[str, list] = {}
    for r in rows:
        by_id.setdefault(r.subject_id, []).append(r)
    return {pid: svc.summary(by_id.get(pid, []), "property") for pid in ids}


# ---------- provider side: feedback + responses ----------
def can_respond(db: Session, r: Review, user: User) -> bool:
    if r.subject_type in ("owner", "broker"):
        return r.subject_id == user.id
    if r.subject_type == "property":
        prop = db.query(Property).filter(Property.id == r.subject_id).first()
        return bool(prop and prop.owner_id == user.id)
    return False  # nobody "owns" a locality


@router.get("/reviews/about-me")
def reviews_about_me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role not in ("owner", "broker"):
        return []
    prop_ids = [p.id for p in db.query(Property).filter(Property.owner_id == user.id).all()]
    rows = (
        db.query(Review)
        .filter(Review.status == "published",
                ((Review.subject_type.in_(("owner", "broker"))) & (Review.subject_id == user.id))
                | ((Review.subject_type == "property") & (Review.subject_id.in_(prop_ids or [""]))))
        .order_by(Review.published_at.desc())
        .all()
    )
    out = []
    for r in rows:
        item = svc.public_review(r)
        item["about"] = (r.tenancy.property_snapshot or {}).get("title") if r.subject_type == "property" else "You"
        own_resp = r.response
        item["my_response"] = ({"body": own_resp.body, "status": own_resp.status} if own_resp else None)
        out.append(item)
    return out


@router.post("/reviews/{review_id}/response", status_code=status.HTTP_201_CREATED)
def respond(review_id: str, body: ResponseIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    r = db.query(Review).filter(Review.id == review_id, Review.status == "published").first()
    if not r or not can_respond(db, r, user):
        raise HTTPException(status_code=404, detail="Review not found")
    if r.response is not None:
        svc.bad("You've already responded. Edit your response instead.", status.HTTP_409_CONFLICT)
    db.add(ReviewResponse(review_id=r.id, responder_id=user.id, body=body.body.strip()))
    db.commit()
    db.refresh(r)
    return svc.public_review(r)


@router.put("/reviews/{review_id}/response")
def edit_response(review_id: str, body: ResponseIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    r = db.query(Review).filter(Review.id == review_id).first()
    if not r or not r.response or r.response.responder_id != user.id:
        raise HTTPException(status_code=404, detail="Response not found")
    if r.response.status == "hidden":
        svc.bad("This response was hidden by SettleMate moderators.", status.HTTP_409_CONFLICT)
    r.response.body = body.body.strip()
    r.response.edited_at = svc.now()
    db.commit()
    db.refresh(r)
    return svc.public_review(r)


# ---------- localities (public) ----------
@router.get("/localities")
def list_localities(db: Session = Depends(get_db)):
    locs = db.query(Locality).filter(Locality.is_active.is_(True)).order_by(Locality.name).all()
    counts = {}
    for r in db.query(Review).filter(Review.subject_type == "locality", Review.status == "published").all():
        counts[r.subject_id] = counts.get(r.subject_id, 0) + 1
    return [{"id": l.id, "slug": l.slug, "name": l.name, "city": l.city, "state_code": l.state_code,
             "review_count": counts.get(l.id, 0)} for l in locs]


@router.get("/localities/{slug}")
def locality_detail(slug: str, db: Session = Depends(get_db)):
    l = db.query(Locality).filter(Locality.slug == slug, Locality.is_active.is_(True)).first()
    if not l:
        raise HTTPException(status_code=404, detail="Locality not found")
    rows = published(db, "locality", l.id)
    return {
        "locality": {"id": l.id, "slug": l.slug, "name": l.name, "city": l.city, "state_code": l.state_code},
        "summary": svc.summary(rows, "locality"),
        "reviews": [svc.public_review(r) for r in rows],
    }


# ---------- review photos ----------
class PhotoIn(BaseModel):
    filename: str = Field(..., min_length=1, max_length=255)
    content_base64: str


@router.post("/reviews/{review_id}/photos", status_code=status.HTTP_201_CREATED)
def upload_photo(review_id: str, body: PhotoIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    r = own_review(db, review_id, user)
    if r.status not in ("pending", "published") or svc.now() >= svc.aware(r.edit_deadline):
        svc.bad("Photos can only be added while the review can still be edited.", status.HTTP_409_CONFLICT)
    if len([p for p in r.photos if p.status != "rejected"]) >= storage.MAX_REVIEW_PHOTOS:
        svc.bad(f"You can add up to {storage.MAX_REVIEW_PHOTOS} photos.")
    data, mime, ext = storage.decode_and_validate(body.content_base64)  # magic bytes, 5 MB, EXIF stripped
    if not mime.startswith("image/"):
        svc.bad("Only JPG or PNG photos can be added to a review.")
    stored, digest = storage.save_review_photo(r.id, data, ext)
    db.add(ReviewPhoto(review_id=r.id, stored_name=stored, mime_type=mime, size_bytes=len(data), sha256=digest))
    db.commit()
    db.refresh(r)
    return author_view(r)


@router.delete("/reviews/{review_id}/photos/{photo_id}")
def delete_photo(review_id: str, photo_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    r = own_review(db, review_id, user)
    p = next((x for x in r.photos if x.id == photo_id), None)
    if not p:
        raise HTTPException(status_code=404, detail="Photo not found")
    storage.delete_review_photo_file(r.id, p.stored_name)
    db.delete(p)
    db.commit()
    db.refresh(r)
    return author_view(r)


@router.get("/review-photos/{photo_id}")
def view_photo(photo_id: str, viewer: Optional[User] = Depends(get_current_user_optional), db: Session = Depends(get_db)):
    """Public for approved photos on published reviews; the author and admins can also see pending ones."""
    p = db.query(ReviewPhoto).filter(ReviewPhoto.id == photo_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Photo not found")
    public = p.status == "approved" and p.review.status == "published"
    privileged = viewer is not None and viewer.status != "suspended" and (
        viewer.role == "admin" or viewer.id == p.review.author_id
    )
    if not public and not privileged:
        raise HTTPException(status_code=404, detail="Photo not found")
    path = storage.review_photo_path(p.review_id, p.stored_name)
    headers = {"X-Content-Type-Options": "nosniff",
               "Cache-Control": "public, max-age=3600" if public else "no-store, private"}
    return FileResponse(path, media_type=p.mime_type, headers=headers)
