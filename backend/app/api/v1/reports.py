from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import User, Property
from app.models.verification import Report
from app.models.rental import Review, ReviewResponse

router = APIRouter(prefix="/reports", tags=["reports"])

CATEGORIES = Literal[
    "fake_listing", "wrong_details", "scam_or_fraud", "already_rented", "harassment", "other",
    # review reports
    "fake_review", "personal_info", "abusive", "dispute",
]


class ReportIn(BaseModel):
    target_type: Literal["property", "user", "review", "review_response"]
    target_id: str = Field(..., min_length=1, max_length=36)
    category: CATEGORIES
    details: Optional[str] = Field(default=None, max_length=2000)


@router.post("", status_code=status.HTTP_201_CREATED)
def create_report(body: ReportIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if body.target_type == "property":
        target = db.query(Property).filter(Property.id == body.target_id).first()
        if target and target.owner_id == user.id:
            raise HTTPException(status_code=400, detail="You can't report your own listing.")
    elif body.target_type == "user":
        target = db.query(User).filter(User.id == body.target_id).first()
        if target and target.id == user.id:
            raise HTTPException(status_code=400, detail="You can't report yourself.")
    elif body.target_type == "review":
        target = db.query(Review).filter(Review.id == body.target_id, Review.status == "published").first()
        if target and target.author_id == user.id:
            raise HTTPException(status_code=400, detail="You can't report your own review. You can edit or withdraw it.")
    else:
        target = db.query(ReviewResponse).filter(ReviewResponse.id == body.target_id).first()
        if target and target.responder_id == user.id:
            raise HTTPException(status_code=400, detail="You can't report your own response.")
    if not target:
        raise HTTPException(status_code=404, detail="We couldn't find what you're reporting.")

    if body.category == "dispute":
        # Only the reviewed owner/broker (or the listing's provider) can formally dispute a review
        if body.target_type != "review" or not _is_review_subject(db, target, user):
            raise HTTPException(status_code=403, detail="Only the owner or broker being reviewed can dispute a review.")

    existing = (
        db.query(Report)
        .filter(Report.reporter_id == user.id, Report.target_type == body.target_type,
                Report.target_id == body.target_id, Report.status.in_(("open", "reviewing")))
        .first()
    )
    if existing:
        return {"id": existing.id, "status": existing.status, "message": "You've already reported this. Our team is reviewing it."}

    report = Report(
        reporter_id=user.id, target_type=body.target_type, target_id=body.target_id,
        category=body.category, details=(body.details or "").strip() or None,
    )
    db.add(report)
    db.commit()
    return {"id": report.id, "status": report.status, "message": "Thanks — our team will review this report."}


def _is_review_subject(db: Session, review: Review, user: User) -> bool:
    if review.subject_type in ("owner", "broker"):
        return review.subject_id == user.id
    if review.subject_type == "property":
        prop = db.query(Property).filter(Property.id == review.subject_id).first()
        return bool(prop and prop.owner_id == user.id)
    return False
