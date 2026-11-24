from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import User, MovePreference, DetailedProfile
from app.schemas.schemas import (
    MovePreferenceUpdate,
    MovePreferenceResponse,
    DetailedProfileUpdate,
    DetailedProfileResponse,
    ProviderProfile,
    UserResponse,
)

router = APIRouter(prefix="/me", tags=["me"])

@router.get("/move-preferences", response_model=MovePreferenceResponse)
def get_my_move_preferences(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    prefs = db.query(MovePreference).filter(MovePreference.user_id == current_user.id).first()
    if not prefs:
        prefs = MovePreference(
            user_id=current_user.id,
            city="Delhi NCR",
            corridor="Old Rajinder Nagar",
            budget_min=12000,
            budget_max=18000,
            move_in_month="Dec 2026",
            habits={
                "food": "Vegetarian",
                "schedule": "Early riser",
                "cleanliness": "Quiet & studious"
            }
        )
        db.add(prefs)
        db.commit()
        db.refresh(prefs)
    return MovePreferenceResponse.model_validate(prefs)

@router.put("/move-preferences", response_model=MovePreferenceResponse)
def update_my_move_preferences(
    req: MovePreferenceUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    prefs = db.query(MovePreference).filter(MovePreference.user_id == current_user.id).first()
    if not prefs:
        prefs = MovePreference(
            user_id=current_user.id,
            city=req.city,
            corridor=req.corridor,
            budget_min=req.budget_min,
            budget_max=req.budget_max,
            move_in_month=req.move_in_month,
            habits=req.habits
        )
        db.add(prefs)
    else:
        prefs.city = req.city
        prefs.corridor = req.corridor
        prefs.budget_min = req.budget_min
        prefs.budget_max = req.budget_max
        prefs.move_in_month = req.move_in_month
        prefs.habits = req.habits

    db.commit()
    db.refresh(prefs)
    return MovePreferenceResponse.model_validate(prefs)

@router.get("/profile", response_model=DetailedProfileResponse)
def get_my_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    prof = db.query(DetailedProfile).filter(DetailedProfile.user_id == current_user.id).first()
    if not prof:
        prof = DetailedProfile(
            user_id=current_user.id,
            bio="",
            occupation="",
            age=22,
            gender="",
            reason="",
            roommate_preferences={},
            housing_preferences={},
            amenities={}
        )
        db.add(prof)
        db.commit()
        db.refresh(prof)
    return DetailedProfileResponse.model_validate(prof)

@router.put("/profile", response_model=DetailedProfileResponse)
def update_my_profile(
    req: DetailedProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    prof = db.query(DetailedProfile).filter(DetailedProfile.user_id == current_user.id).first()
    if not prof:
        prof = DetailedProfile(
            user_id=current_user.id,
            bio=req.bio,
            occupation=req.occupation,
            age=req.age,
            gender=req.gender,
            reason=req.reason,
            roommate_preferences=req.roommate_preferences,
            housing_preferences=req.housing_preferences,
            amenities=req.amenities,
        )
        db.add(prof)
    else:
        if req.bio is not None:
            prof.bio = req.bio
        if req.occupation is not None:
            prof.occupation = req.occupation
        if req.age is not None:
            prof.age = req.age
        if req.gender is not None:
            prof.gender = req.gender
        if req.reason is not None:
            prof.reason = req.reason
        prof.roommate_preferences = req.roommate_preferences
        prof.housing_preferences = req.housing_preferences
        prof.amenities = req.amenities

    db.commit()
    db.refresh(prof)
    return DetailedProfileResponse.model_validate(prof)


@router.put("/provider-profile", response_model=UserResponse)
def update_provider_profile(
    req: ProviderProfile,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Save owner/broker onboarding details (agency, RERA, corridors, ...)."""
    if current_user.role not in ("owner", "broker"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only owners and brokers have a business profile")
    data = req.model_dump(exclude_none=True)
    # Store a plain JSON dict (merging so partial updates don't wipe earlier fields)
    current_user.provider_profile = {**(current_user.provider_profile or {}), **data}
    if data.get("phone"):
        current_user.phone = data["phone"]
    db.commit()
    db.refresh(current_user)
    return UserResponse.model_validate(current_user)
