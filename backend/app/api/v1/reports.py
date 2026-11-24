from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import User, Property
from app.models.verification import Report

router = APIRouter(prefix="/reports", tags=["reports"])

CATEGORIES = Literal["fake_listing", "wrong_details", "scam_or_fraud", "already_rented", "harassment", "other"]


class ReportIn(BaseModel):
    target_type: Literal["property", "user"]
    target_id: str = Field(..., min_length=1, max_length=36)
    category: CATEGORIES
    details: Optional[str] = Field(default=None, max_length=2000)


@router.post("", status_code=status.HTTP_201_CREATED)
def create_report(body: ReportIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if body.target_type == "property":
        target = db.query(Property).filter(Property.id == body.target_id).first()
        if target and target.owner_id == user.id:
            raise HTTPException(status_code=400, detail="You can't report your own listing.")
    else:
        target = db.query(User).filter(User.id == body.target_id).first()
        if target and target.id == user.id:
            raise HTTPException(status_code=400, detail="You can't report yourself.")
    if not target:
        raise HTTPException(status_code=404, detail="We couldn't find what you're reporting.")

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
