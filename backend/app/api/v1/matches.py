from typing import List, Optional
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import User, MovePreference, DetailedProfile, Connection
from app.schemas.schemas import MatchResponse

router = APIRouter(tags=["matches"])

def compute_initials(name: str) -> str:
    parts = name.strip().split()
    if not parts:
        return "SM"
    if len(parts) == 1:
        return parts[0][:2].upper()
    return f"{parts[0][0]}{parts[-1][0]}".upper()

def format_budget(b_min: int, b_max: int) -> str:
    k_min = b_min // 1000
    k_max = b_max // 1000
    return f"₹{k_min}k–{k_max}k / mo"

@router.get("/matches", response_model=List[MatchResponse])
def get_matches(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    # Get current user's preferences
    user_pref = db.query(MovePreference).filter(MovePreference.user_id == current_user.id).first()
    user_prof = db.query(DetailedProfile).filter(DetailedProfile.user_id == current_user.id).first()

    my_corridor = (user_pref.corridor.strip() if user_pref and user_pref.corridor else "Old Rajinder Nagar")
    my_bmin = user_pref.budget_min if user_pref else 12000
    my_bmax = user_pref.budget_max if user_pref else 18000
    my_month = (user_pref.move_in_month.strip() if user_pref and user_pref.move_in_month else "Dec 2026")

    # Get all other real relocators
    other_users = db.query(User).filter(
        User.id != current_user.id,
        User.role == "relocator",
        User.status != "suspended",
        ~User.email.like("tester_%"),
        ~User.name.like("%Arjun%"),
    ).all()

    # Pre-fetch existing connections involving current user
    connections = db.query(Connection).filter(
        or_(
            Connection.from_user_id == current_user.id,
            Connection.to_user_id == current_user.id
        )
    ).all()

    connection_map = {}
    for c in connections:
        other_id = c.to_user_id if c.from_user_id == current_user.id else c.from_user_id
        connection_map[other_id] = c

    matches: List[MatchResponse] = []

    for other in other_users:
        o_pref = db.query(MovePreference).filter(MovePreference.user_id == other.id).first()
        o_prof = db.query(DetailedProfile).filter(DetailedProfile.user_id == other.id).first()

        o_corridor = o_pref.corridor.strip() if o_pref and o_pref.corridor else "Old Rajinder Nagar"
        o_bmin = o_pref.budget_min if o_pref else 12000
        o_bmax = o_pref.budget_max if o_pref else 18000
        o_month = o_pref.move_in_month.strip() if o_pref and o_pref.move_in_month else "Dec 2026"

        # Check corridor match (case-insensitive substring or equality)
        corridor_match = (
            my_corridor.lower() in o_corridor.lower() or
            o_corridor.lower() in my_corridor.lower()
        )

        # Check budget overlap
        budget_overlap = not (o_bmax < my_bmin or o_bmin > my_bmax)

        # Check timeline match
        timeline_match = (my_month.lower() == o_month.lower())

        # Relocators only see flatmates in their corridor; owners/brokers see all demand
        is_provider = current_user.role in ("owner", "broker")
        if not corridor_match and not is_provider:
            continue

        score = 65
        reasons = [f"Destination corridor match: {o_corridor}"]

        if budget_overlap:
            score += 12
            reasons.append("Overlapping budget range")
        
        if timeline_match:
            score += 10
            reasons.append(f"Matching move-in timeline: {o_month}")

        # Check habits overlap
        o_habits: List[str] = []
        if o_pref and isinstance(o_pref.habits, dict):
            for val in o_pref.habits.values():
                if isinstance(val, str) and val.strip():
                    o_habits.append(val.strip())
        elif o_pref and isinstance(o_pref.habits, list):
            o_habits.extend([str(h) for h in o_pref.habits])

        # If detailed habits exist in profile
        if o_prof:
            if o_prof.occupation:
                pass
            if isinstance(o_prof.roommate_preferences, dict):
                vibe = o_prof.roommate_preferences.get("roommateVibe")
                if vibe and isinstance(vibe, str):
                    o_habits.append(vibe.split("(")[0].strip())

        # Habit alignment scoring
        if user_pref and o_pref:
            user_habits_dict = user_pref.habits if isinstance(user_pref.habits, dict) else {}
            other_habits_dict = o_pref.habits if isinstance(o_pref.habits, dict) else {}
            
            # Food
            u_food = user_habits_dict.get("food", "").lower()
            o_food = other_habits_dict.get("food", "").lower()
            if u_food and o_food and (u_food == o_food or "flexible" in u_food or "flexible" in o_food):
                score += 5
                reasons.append("Compatible kitchen & food rhythm")

            # Schedule
            u_sched = user_habits_dict.get("schedule", "").lower()
            o_sched = other_habits_dict.get("schedule", "").lower()
            if u_sched and o_sched and (u_sched == o_sched or "flexible" in u_sched):
                score += 5
                reasons.append("Compatible daytime/sleeping rhythm")

        # Cap score at 98%
        match_percentage = min(score, 98)

        # Connection check
        conn = connection_map.get(other.id)
        conn_status = conn.status if conn else None
        conn_id = conn.id if conn else None

        # Privacy rule: Never return phone numbers unless connection is accepted
        phone = other.phone if (conn and conn.status == "accepted") else None

        # Ensure habits list has fallback if empty
        if not o_habits:
            o_habits = ["Early riser", "Quiet & studious", "Shared weekly cleaning"]

        matches.append(MatchResponse(
            identity_verified=other.identity_status == "verified",
            id=other.id,
            name=other.name,
            email=other.email,
            initials=compute_initials(other.name),
            age=o_prof.age if o_prof and o_prof.age else 22,
            occupation=o_prof.occupation if o_prof and o_prof.occupation else (other.role.capitalize() or "Active Relocator"),
            location=o_corridor,
            timeline=o_month,
            budget=format_budget(o_bmin, o_bmax),
            habits=o_habits[:3],
            match_percentage=match_percentage,
            match_reasons=reasons,
            bio=o_prof.bio if o_prof else None,
            phone=phone,
            connection_status=conn_status,
            connection_id=conn_id,
        ))

    # Rank by match_percentage descending
    matches.sort(key=lambda m: m.match_percentage, reverse=True)
    return matches
