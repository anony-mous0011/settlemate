"""
Paperwork Copilot for tenants, owners and brokers (no AI, see services/paperwork.py).
Searches only admin-approved official sources; never stores the questions people ask.
"""
from datetime import datetime, timezone
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import User
from app.models.paperwork import (
    JURISDICTIONS, ChecklistTemplate, KnowledgeFaq, KnowledgeSource, RentalChecklist,
)
from app.models.rental import Tenancy
from app.services import paperwork as pw
from app.services import rental as rsvc

router = APIRouter(prefix="/paperwork", tags=["paperwork"])

Role = Literal["tenant", "owner", "broker"]


def role_of(user: User) -> str:
    return "tenant" if user.role == "relocator" else user.role if user.role in ("owner", "broker") else "tenant"


def check_jurisdiction(code: str) -> str:
    code = (code or "").upper()
    if code not in JURISDICTIONS:
        raise HTTPException(status_code=400, detail="Unknown state or region.")
    return code


@router.get("/jurisdictions")
def jurisdictions(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """Every region, with how much approved material it has (so the UI can be honest about coverage)."""
    srcs = dict(db.query(KnowledgeSource.jurisdiction_code, func.count(KnowledgeSource.id))
                .filter(KnowledgeSource.status == "approved").group_by(KnowledgeSource.jurisdiction_code).all())
    faqs = dict(db.query(KnowledgeFaq.jurisdiction_code, func.count(KnowledgeFaq.id))
                .join(KnowledgeSource, KnowledgeSource.id == KnowledgeFaq.source_id)
                .filter(KnowledgeFaq.status == "approved", KnowledgeSource.status == "approved")
                .group_by(KnowledgeFaq.jurisdiction_code).all())
    tpls = dict(db.query(ChecklistTemplate.jurisdiction_code, func.count(ChecklistTemplate.id))
                .filter(ChecklistTemplate.status == "approved").group_by(ChecklistTemplate.jurisdiction_code).all())
    return {
        "my_role": role_of(user),
        "jurisdictions": [
            {"code": c, "name": n, "sources": srcs.get(c, 0), "faqs": faqs.get(c, 0), "checklists": tpls.get(c, 0)}
            for c, n in JURISDICTIONS.items()
        ],
        "disclaimer": pw.DISCLAIMER,
    }


@router.get("/search")
def search(
    q: str = Query(..., min_length=2, max_length=300),
    jurisdiction: str = Query(...),
    role: Optional[Role] = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return pw.search(db, q, check_jurisdiction(jurisdiction), role or role_of(user))


@router.get("/faqs")
def faqs(jurisdiction: str, role: Optional[Role] = None, db: Session = Depends(get_db),
         user: User = Depends(get_current_user)):
    code = check_jurisdiction(jurisdiction)
    return {"faqs": [pw.faq_view(f) for f in pw.live_faqs(db, code, role or role_of(user))], "disclaimer": pw.DISCLAIMER}


@router.get("/sources")
def sources(jurisdiction: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """The approved library for a region (titles and links only)."""
    code = check_jurisdiction(jurisdiction)
    rows = (db.query(KnowledgeSource)
            .filter(KnowledgeSource.status == "approved", KnowledgeSource.jurisdiction_code.in_((code, "IN")))
            .order_by(KnowledgeSource.jurisdiction_code.desc(), KnowledgeSource.title).all())
    return [pw.citation(s) for s in rows]


# ---------- checklists ----------
def template_view(db: Session, t: ChecklistTemplate) -> dict:
    ids = {i.get("source_id") for i in (t.items or []) if i.get("source_id")}
    srcs = {s.id: s for s in db.query(KnowledgeSource).filter(KnowledgeSource.id.in_(ids or [""])).all()}
    items = []
    for i in t.items or []:
        s = srcs.get(i.get("source_id"))
        items.append({
            "key": i["key"], "label": i["label"], "detail": i.get("detail"),
            # A citation only while its source is still approved; otherwise it's shown as a practical tip
            "citation": pw.citation(s) if s is not None and s.status == "approved" else None,
        })
    return {
        "id": t.id, "title": t.title, "role": t.role, "jurisdiction": t.jurisdiction_code,
        "jurisdiction_name": JURISDICTIONS.get(t.jurisdiction_code), "version": t.version,
        "approved_at": t.approved_at, "items": items,
    }


def approved_template(db: Session, code: str, role: str) -> Optional[ChecklistTemplate]:
    return (db.query(ChecklistTemplate)
            .filter(ChecklistTemplate.status == "approved", ChecklistTemplate.jurisdiction_code == code,
                    ChecklistTemplate.role == role)
            .order_by(ChecklistTemplate.approved_at.desc()).first())


def can_use(db: Session, c: RentalChecklist, user: User) -> bool:
    if c.owner_user_id == user.id:
        return True
    return c.tenancy is not None and c.tenancy.status in ("proposed", "active", "ended", "disputed") \
        and rsvc.is_participant(c.tenancy, user.id)


def names(db: Session, ids) -> dict:
    ids = {i for i in ids if i}
    return {u.id: u.name for u in db.query(User).filter(User.id.in_(ids or [""])).all()}


def checklist_view(db: Session, c: RentalChecklist, user: User) -> dict:
    tpl = template_view(db, c.template)
    state = c.items_state or {}
    who = names(db, [v.get("done_by") for v in state.values()])
    items = []
    for i in tpl["items"]:
        s = state.get(i["key"]) or {}
        items.append({**i, "done": bool(s.get("done")), "done_at": s.get("done_at"),
                      "done_by": ("You" if s.get("done_by") == user.id else who.get(s.get("done_by"))) if s.get("done") else None})
    t = c.tenancy
    return {
        "id": c.id,
        "template": {k: tpl[k] for k in ("id", "title", "role", "jurisdiction", "jurisdiction_name", "version")},
        "shared": t is not None,
        "tenancy": {"id": t.id, "title": (t.property_snapshot or {}).get("title"), "status": t.status} if t else None,
        "mine": c.owner_user_id == user.id,
        "items": items,
        "done": sum(1 for i in items if i["done"]),
        "total": len(items),
        "updated_at": c.updated_at,
    }


@router.get("/checklist")
def checklist_template(jurisdiction: str, role: Optional[Role] = None, db: Session = Depends(get_db),
                       user: User = Depends(get_current_user)):
    code = check_jurisdiction(jurisdiction)
    t = approved_template(db, code, role or role_of(user))
    return {"template": template_view(db, t) if t else None, "disclaimer": pw.DISCLAIMER}


class ChecklistIn(BaseModel):
    template_id: str
    tenancy_id: Optional[str] = None


@router.post("/checklists", status_code=status.HTTP_201_CREATED)
def create_checklist(body: ChecklistIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    t = db.query(ChecklistTemplate).filter(ChecklistTemplate.id == body.template_id,
                                           ChecklistTemplate.status == "approved").first()
    if not t:
        raise HTTPException(status_code=404, detail="That checklist isn't available.")
    tenancy = None
    if body.tenancy_id:
        tenancy = db.query(Tenancy).filter(Tenancy.id == body.tenancy_id).first()
        if not tenancy or not rsvc.is_participant(tenancy, user.id) or tenancy.status == "cancelled":
            raise HTTPException(status_code=404, detail="Tenancy not found.")
        # One shared checklist per tenancy and template, whoever created it
        existing = db.query(RentalChecklist).filter(RentalChecklist.template_id == t.id,
                                                    RentalChecklist.tenancy_id == tenancy.id).first()
    else:
        existing = db.query(RentalChecklist).filter(RentalChecklist.template_id == t.id,
                                                    RentalChecklist.owner_user_id == user.id,
                                                    RentalChecklist.tenancy_id.is_(None)).first()
    if existing:
        return checklist_view(db, existing, user)
    c = RentalChecklist(template_id=t.id, owner_user_id=user.id, tenancy_id=tenancy.id if tenancy else None, items_state={})
    db.add(c)
    db.commit()
    db.refresh(c)
    return checklist_view(db, c, user)


@router.get("/checklists/mine")
def my_checklists(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.query(RentalChecklist).filter(RentalChecklist.owner_user_id == user.id).all()
    mine_ids = {r.id for r in rows}
    for c in db.query(RentalChecklist).filter(RentalChecklist.tenancy_id.isnot(None)).all():
        if c.id not in mine_ids and can_use(db, c, user):
            rows.append(c)
    rows.sort(key=lambda c: c.updated_at or c.created_at, reverse=True)
    return [checklist_view(db, c, user) for c in rows]


def get_checklist(db: Session, cid: str, user: User) -> RentalChecklist:
    c = db.query(RentalChecklist).filter(RentalChecklist.id == cid).first()
    if not c or not can_use(db, c, user):
        raise HTTPException(status_code=404, detail="Checklist not found.")
    return c


class TickIn(BaseModel):
    done: bool


@router.put("/checklists/{cid}/items/{key}")
def tick(cid: str, key: str, body: TickIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    c = get_checklist(db, cid, user)
    if key not in {i["key"] for i in (c.template.items or [])}:
        raise HTTPException(status_code=404, detail="Item not found.")
    state = dict(c.items_state or {})
    state[key] = {"done": body.done, "done_by": user.id if body.done else None,
                  "done_at": datetime.now(timezone.utc).isoformat() if body.done else None}
    c.items_state = state  # reassign so SQLAlchemy notices the JSON change
    c.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(c)
    return checklist_view(db, c, user)


@router.delete("/checklists/{cid}")
def delete_checklist(cid: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    c = get_checklist(db, cid, user)
    if c.owner_user_id != user.id:
        raise HTTPException(status_code=403, detail="Only the person who started this checklist can remove it.")
    db.delete(c)
    db.commit()
    return {"id": cid, "deleted": True}
