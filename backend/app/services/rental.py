"""
Rules for tenancies and reviews (docs/RENTAL_TRUST_PLAN.md).

Key rules:
  * A tenancy becomes ACTIVE only when the provider (owner/broker) AND at least one tenant confirmed it.
  * A tenant may review only their own confirmed tenancy, after move-out or after 3 months of living there.
  * One review per (tenancy, author, subject type). Providers can respond, never delete.
  * "Verified tenancy" is computed: admin-verified tenancy, or both people's IDs checked by an admin.
  * No aggregate score is ever computed for a person (owner/broker); only for properties and localities.
"""
import re
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.models import Connection, Property, User
from app.models.rental import CATEGORY_KEYS, Locality, Review, Tenancy, TenancyTenant
from app.core.migrations import match_locality

REVIEW_AFTER_MONTHS = 3
EDIT_WINDOW_DAYS = 14
NEW_ACCOUNT_HOLD_DAYS = 7
OPEN_TENANCY = ("proposed", "active", "disputed")

PHONE_RE = re.compile(r"(\+?91[\s-]?)?\b[6-9]\d{4}[\s-]?\d{5}\b")
EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
MONTH_RE = re.compile(r"^(20\d\d)-(0[1-9]|1[0-2])$")


def now():
    return datetime.now(timezone.utc)


def aware(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def bad(msg: str, code: int = status.HTTP_400_BAD_REQUEST):
    raise HTTPException(status_code=code, detail=msg)


# ---------- months ----------
def parse_month(value: str) -> tuple:
    m = MONTH_RE.match(value or "")
    if not m:
        bad("Use a month like 2026-12.")
    return int(m.group(1)), int(m.group(2))


def month_index(value: str) -> int:
    y, m = parse_month(value)
    return y * 12 + (m - 1)


def current_month_index() -> int:
    n = now()
    return n.year * 12 + (n.month - 1)


def validate_move_in(value: str) -> None:
    idx = month_index(value)
    if idx > current_month_index() + 3:
        bad("Move-in month can be at most 3 months ahead.")
    if idx < 2015 * 12:
        bad("Move-in month looks too far in the past.")


# ---------- localities ----------
def assign_locality(db: Session, prop: Property) -> None:
    """Auto-map a listing's free-text location to a canonical locality (admins can override)."""
    locs = [(l.id, l.keywords or []) for l in db.query(Locality).filter(Locality.is_active.is_(True)).all()]
    prop.locality_id = match_locality(prop.location, locs)


# ---------- tenancies ----------
def connected(db: Session, a: str, b: str) -> bool:
    return (
        db.query(Connection)
        .filter(
            Connection.status == "accepted",
            ((Connection.from_user_id == a) & (Connection.to_user_id == b))
            | ((Connection.from_user_id == b) & (Connection.to_user_id == a)),
        )
        .first()
        is not None
    )


def tenant_row(t: Tenancy, user_id: str) -> Optional[TenancyTenant]:
    return next((x for x in t.tenants if x.user_id == user_id), None)


def is_participant(t: Tenancy, user_id: str) -> bool:
    return t.provider_id == user_id or tenant_row(t, user_id) is not None


def maybe_activate(t: Tenancy) -> None:
    """Proposed -> active once the provider and at least one tenant confirmed."""
    if t.status == "proposed" and t.provider_confirmed_at and any(x.confirmed_at for x in t.tenants):
        t.status = "active"
        if t.property is not None:
            t.property.status = "Occupied"


def snapshot(prop: Property, locality: Optional[Locality]) -> dict:
    # Deliberately no street address: title, type and the locality name only
    return {
        "title": prop.title,
        "property_type": prop.property_type,
        "locality": locality.name if locality else None,
        "city": prop.city,
    }


# ---------- review eligibility ----------
def can_review_now(t: Tenancy) -> bool:
    if t.status == "ended":
        return True
    if t.status == "active":
        return current_month_index() - month_index(t.move_in_month) >= REVIEW_AFTER_MONTHS
    return False


def reviewable_subjects(t: Tenancy) -> List[Dict[str, str]]:
    subjects = []
    if t.property_id:
        subjects.append({"subject_type": "property", "subject_id": t.property_id})
    if t.locality_id:
        subjects.append({"subject_type": "locality", "subject_id": t.locality_id})
    subjects.append({"subject_type": "owner" if t.provider_role == "owner" else "broker", "subject_id": t.provider_id})
    return subjects


def eligibility(db: Session, t: Tenancy, author: User) -> dict:
    """What `author` may review for tenancy `t`, and why not if they can't yet."""
    row = tenant_row(t, author.id)
    reason = None
    if row is None or row.confirmed_at is None:
        reason = "Only confirmed tenants of this tenancy can review it."
    elif t.status in ("proposed", "cancelled"):
        reason = "The tenancy hasn't been confirmed by both sides."
    elif t.status == "disputed":
        reason = "This tenancy is under review by SettleMate."
    elif not can_review_now(t):
        due = month_index(t.move_in_month) + REVIEW_AFTER_MONTHS
        reason = f"You can review after moving out, or from {due // 12}-{due % 12 + 1:02d} (3 months after move-in)."
    existing = {
        r.subject_type: r
        for r in db.query(Review).filter(Review.tenancy_id == t.id, Review.author_id == author.id).all()
    }
    return {
        "can_review": reason is None,
        "reason": reason,
        "subjects": [
            {
                **s,
                "review_id": existing[s["subject_type"]].id if s["subject_type"] in existing else None,
                "review_status": existing[s["subject_type"]].status if s["subject_type"] in existing else None,
            }
            for s in reviewable_subjects(t)
        ],
    }


def verified_tenancy(t: Tenancy, author: User) -> bool:
    """Shown as 'Verified tenancy' only when a human checked the evidence."""
    if t.admin_verified:
        return True
    provider = t.provider
    return bool(
        author.identity_status == "verified"
        and provider is not None
        and provider.identity_status == "verified"
    )


def hold_reason(author: User, *texts: Optional[str]) -> Optional[str]:
    """Reasons to hold a review for moderation instead of publishing immediately."""
    joined = " ".join(t for t in texts if t)
    if PHONE_RE.search(joined):
        return "Contains what looks like a phone number"
    if EMAIL_RE.search(joined):
        return "Contains an email address"
    created = aware(author.created_at)
    if created and now() - created < timedelta(days=NEW_ACCOUNT_HOLD_DAYS):
        return "Reviewer's account is less than 7 days old"
    return None


def validate_ratings(subject_type: str, overall: int, categories: Dict[str, Optional[int]]) -> Dict[str, int]:
    if not isinstance(overall, int) or not 1 <= overall <= 5:
        bad("Overall rating must be 1 to 5.")
    allowed = CATEGORY_KEYS[subject_type]
    clean = {}
    for k, v in (categories or {}).items():
        if k not in allowed:
            bad(f"'{k}' isn't a rating category for this review.")
        if v is None:
            continue
        if not isinstance(v, int) or not 1 <= v <= 5:
            bad("Category ratings must be 1 to 5.")
        clean[k] = v
    return clean


def display_name(r: Review) -> str:
    if r.display_name_mode == "first_name" and r.author and r.author.name:
        return r.author.name.split()[0]
    return "Anonymous tenant"


def month_label(value: Optional[str]) -> Optional[str]:
    if not value:
        return None
    y, m = parse_month(value)
    return datetime(y, m, 1).strftime("%b %Y")


def public_review(r: Review) -> dict:
    """Everything the public may see. No tenancy id, no author id, no address."""
    t = r.tenancy
    resp = r.response if r.response and r.response.status == "published" else None
    return {
        "id": r.id,
        "subject_type": r.subject_type,
        "overall_rating": r.overall_rating,
        "category_ratings": r.category_ratings or {},
        "body": r.body,
        "move_in_note": r.move_in_note,
        "move_out_note": r.move_out_note,
        "display_name": display_name(r),
        "verified_tenancy": r.verified_tenancy,
        "stayed": {
            "from": month_label(t.move_in_month) if t else None,
            "to": month_label(t.move_out_month) if t and t.move_out_month else None,
        },
        "edited": r.edited_at is not None,
        "published_at": r.published_at,
        "response": {"body": resp.body, "created_at": resp.created_at, "edited": resp.edited_at is not None} if resp else None,
        # Only moderator-approved photos are ever public
        "photos": [{"id": p.id} for p in (r.photos or []) if p.status == "approved"],
    }


def summary(reviews: List[Review], subject_type: str) -> dict:
    """Averages for properties/localities only. People never get a score."""
    count = len(reviews)
    out = {"count": count}
    if subject_type in ("owner", "broker") or count == 0:
        return out
    out["overall"] = round(sum(r.overall_rating for r in reviews) / count, 1)
    cats: Dict[str, List[int]] = {}
    for r in reviews:
        for k, v in (r.category_ratings or {}).items():
            cats.setdefault(k, []).append(v)
    # Category averages only once there are enough opinions to be meaningful
    out["categories"] = {k: round(sum(v) / len(v), 1) for k, v in cats.items() if len(v) >= 2}
    return out
