"""
Tenancy records: the link between a tenant (or flatmate group) and a rented SettleMate listing.
Both sides must confirm. Only participants (and admins, via /admin) can see a tenancy.
"""
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import Property, User
from app.models.rental import Locality, Tenancy, TenancyTenant
from app.services import rental as svc

router = APIRouter(prefix="/tenancies", tags=["tenancies"])


class ProposeIn(BaseModel):
    property_id: str
    move_in_month: str = Field(..., examples=["2026-12"])
    # Provider: the relocator(s) renting. Tenant: optional co-tenants (flatmates).
    tenant_ids: List[str] = Field(default_factory=list, max_length=4)


class EndIn(BaseModel):
    move_out_month: str


class DisputeIn(BaseModel):
    reason: str = Field(..., min_length=10, max_length=1000)


def not_found():
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenancy not found")


def get_own(db: Session, tenancy_id: str, user: User) -> Tenancy:
    t = db.query(Tenancy).filter(Tenancy.id == tenancy_id).first()
    if not t or not svc.is_participant(t, user.id):
        not_found()  # 404 for non-participants: tenancy details are private
    return t


def tenancy_out(db: Session, t: Tenancy, me: User) -> dict:
    my_row = svc.tenant_row(t, me.id)
    i_am_provider = t.provider_id == me.id
    needs_me = (
        t.status == "proposed" and i_am_provider and t.provider_confirmed_at is None
    ) or (t.status in ("proposed", "active") and my_row is not None and my_row.confirmed_at is None)
    out = {
        "id": t.id,
        "property_id": t.property_id,
        "property": t.property_snapshot,
        "locality_id": t.locality_id,
        "status": t.status,
        "move_in_month": t.move_in_month,
        "move_out_month": t.move_out_month,
        "my_role": "provider" if i_am_provider else "tenant",
        "provider": {"id": t.provider_id, "name": t.provider.name if t.provider else "—", "role": t.provider_role},
        "provider_confirmed": t.provider_confirmed_at is not None,
        "tenants": [
            {"id": x.user_id, "name": x.user.name if x.user else "—", "confirmed": x.confirmed_at is not None}
            for x in t.tenants
        ],
        "needs_my_confirmation": needs_me,
        "admin_verified": t.admin_verified,
        "proposed_by_me": t.proposed_by == me.id,
        "created_at": t.created_at,
    }
    # Did I share my rent agreement with SettleMate to get this tenancy verified?
    from app.models.agreements import AgreementCase
    ev = db.query(AgreementCase).filter(AgreementCase.tenancy_id == t.id, AgreementCase.user_id == me.id,
                                        AgreementCase.shared_with_admin_at.isnot(None)).first()
    out["my_evidence"] = {"id": ev.id, "filename": ev.original_filename, "shared_at": ev.shared_with_admin_at} if ev else None
    if my_row is not None:
        out["review"] = svc.eligibility(db, t, me)
    return out


@router.get("/mine")
def my_tenancies(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    as_tenant = db.query(Tenancy).join(TenancyTenant).filter(TenancyTenant.user_id == user.id)
    as_provider = db.query(Tenancy).filter(Tenancy.provider_id == user.id)
    rows = {t.id: t for t in list(as_tenant.all()) + list(as_provider.all())}
    ordered = sorted(rows.values(), key=lambda t: svc.aware(t.created_at), reverse=True)
    return [tenancy_out(db, t, user) for t in ordered]


@router.get("/{tenancy_id}")
def get_tenancy(tenancy_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return tenancy_out(db, get_own(db, tenancy_id, user), user)


@router.post("", status_code=status.HTTP_201_CREATED)
def propose(body: ProposeIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    prop = db.query(Property).filter(Property.id == body.property_id).first()
    if not prop:
        raise HTTPException(status_code=404, detail="Listing not found")
    svc.validate_move_in(body.move_in_month)
    provider = db.query(User).filter(User.id == prop.owner_id).first()
    if not provider or provider.role not in ("owner", "broker"):
        svc.bad("This listing has no owner or broker account to confirm a tenancy.")

    tenant_ids = list(dict.fromkeys(i for i in body.tenant_ids if i))  # de-duplicate, keep order
    if user.id == prop.owner_id:
        # Provider marks the flat as rented to connected relocator(s)
        if not tenant_ids:
            svc.bad("Choose at least one relocator who is renting this flat.")
        proposer_is_provider = True
    elif user.role == "relocator":
        if not svc.connected(db, user.id, prop.owner_id):
            svc.bad("You need an accepted connection with this listing's owner or broker first.")
        tenant_ids = [user.id] + [i for i in tenant_ids if i != user.id]
        proposer_is_provider = False
    else:
        raise HTTPException(status_code=403, detail="Only the listing's owner/broker or a relocator can record a tenancy.")

    if len(tenant_ids) > 4:
        svc.bad("A tenancy can have at most 4 tenants.")
    tenants = db.query(User).filter(User.id.in_(tenant_ids)).all()
    if len(tenants) != len(tenant_ids) or any(t.role != "relocator" or t.status == "suspended" for t in tenants):
        svc.bad("Every tenant must be an active relocator account.")
    for tid in tenant_ids:
        # Anyone named must have an accepted connection with the provider (or be the proposer)
        if tid != user.id and not svc.connected(db, tid, prop.owner_id):
            svc.bad("Every tenant must have an accepted connection with the owner/broker.")
        clash = (
            db.query(Tenancy).join(TenancyTenant)
            .filter(Tenancy.property_id == prop.id, TenancyTenant.user_id == tid, Tenancy.status.in_(svc.OPEN_TENANCY))
            .first()
        )
        if clash:
            svc.bad("One of these tenants already has an open tenancy record for this listing.")

    locality = db.query(Locality).filter(Locality.id == prop.locality_id).first() if prop.locality_id else None
    t = Tenancy(
        property_id=prop.id, property_snapshot=svc.snapshot(prop, locality), locality_id=prop.locality_id,
        provider_id=prop.owner_id, provider_role=provider.role, move_in_month=body.move_in_month,
        status="proposed", proposed_by=user.id,
        provider_confirmed_at=svc.now() if proposer_is_provider else None,
    )
    db.add(t)
    db.flush()
    for tid in tenant_ids:
        t.tenants.append(TenancyTenant(user_id=tid, confirmed_at=svc.now() if tid == user.id else None))
    svc.maybe_activate(t)
    db.commit()
    db.refresh(t)
    return tenancy_out(db, t, user)


@router.post("/{tenancy_id}/confirm")
def confirm(tenancy_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    t = get_own(db, tenancy_id, user)
    row = svc.tenant_row(t, user.id)
    # A co-tenant may still confirm after the tenancy became active (their flatmate confirmed first)
    co_tenant_late = t.status == "active" and row is not None and row.confirmed_at is None
    if t.status != "proposed" and not co_tenant_late:
        svc.bad("Only a proposed tenancy can be confirmed.", status.HTTP_409_CONFLICT)
    if t.provider_id == user.id:
        t.provider_confirmed_at = t.provider_confirmed_at or svc.now()
    elif row is not None:
        row.confirmed_at = row.confirmed_at or svc.now()
    svc.maybe_activate(t)
    db.commit()
    db.refresh(t)
    return tenancy_out(db, t, user)


@router.post("/{tenancy_id}/decline")
def decline(tenancy_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Say 'this isn't right' before it's confirmed. A tenant removes themselves; the provider cancels."""
    t = get_own(db, tenancy_id, user)
    if t.status != "proposed":
        svc.bad("Only a proposed tenancy can be declined. Use 'report a problem' instead.", status.HTTP_409_CONFLICT)
    if t.provider_id == user.id:
        t.status = "cancelled"
    else:
        row = svc.tenant_row(t, user.id)
        t.tenants.remove(row)
        if not t.tenants:
            t.status = "cancelled"
    db.commit()
    if t.status == "cancelled" or not svc.is_participant(t, user.id):
        return {"id": t.id, "status": t.status}
    db.refresh(t)
    return tenancy_out(db, t, user)


@router.post("/{tenancy_id}/end")
def end(tenancy_id: str, body: EndIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    t = get_own(db, tenancy_id, user)
    if t.status != "active":
        svc.bad("Only an active tenancy can be ended.", status.HTTP_409_CONFLICT)
    if svc.month_index(body.move_out_month) < svc.month_index(t.move_in_month):
        svc.bad("Move-out month can't be before the move-in month.")
    if svc.month_index(body.move_out_month) > svc.current_month_index() + 1:
        svc.bad("Move-out month can't be more than a month ahead.")
    t.move_out_month = body.move_out_month
    t.status = "ended"
    db.commit()
    db.refresh(t)
    return tenancy_out(db, t, user)


@router.post("/{tenancy_id}/dispute")
def dispute(tenancy_id: str, body: DisputeIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """A participant says the record is wrong; SettleMate admins review it."""
    t = get_own(db, tenancy_id, user)
    if t.status in ("disputed", "cancelled"):
        svc.bad("This tenancy is already under review or cancelled.", status.HTTP_409_CONFLICT)
    t.status_before_dispute = t.status
    t.status = "disputed"
    t.dispute_reason = body.reason.strip()
    t.disputed_by = user.id
    db.commit()
    db.refresh(t)
    return tenancy_out(db, t, user)
