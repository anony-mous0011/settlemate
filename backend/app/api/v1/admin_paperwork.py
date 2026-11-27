"""
Admin: the Paperwork Copilot library. Every state change is written to the append-only audit log.

Workflow for sources and FAQs: draft -> pending_review -> approved | rejected; approved -> outdated.
Changing an approved source's text or details sends it back to draft (it must be re-checked).
"""
import re
from datetime import datetime, timezone
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.core import audit
from app.core.database import get_db
from app.core.security import require_admin
from app.models.models import User
from app.models.paperwork import (
    AUDIENCES, JURISDICTIONS, SOURCE_TYPES, TOPICS, ChecklistTemplate, KnowledgeFaq, KnowledgeSource,
)
from app.services import paperwork as pw

router = APIRouter(prefix="/admin/paperwork", tags=["admin-paperwork"], dependencies=[Depends(require_admin)])


def admin_user(user: User = Depends(require_admin)) -> User:
    return user


def now():
    return datetime.now(timezone.utc)


class ReasonIn(BaseModel):
    reason: str = Field(..., min_length=3, max_length=2000)


def _code(v: str) -> str:
    v = (v or "").upper()
    if v not in JURISDICTIONS:
        raise ValueError("Unknown state or region")
    return v


# ---------- sources ----------
class SourceIn(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    jurisdiction_code: str
    department: Optional[str] = Field(None, max_length=160)
    source_type: Literal[SOURCE_TYPES]  # type: ignore[valid-type]
    is_official: bool = True
    topics: List[str] = Field(default_factory=list)
    source_url: str = Field(..., max_length=500)
    effective_date: Optional[str] = None

    @field_validator("jurisdiction_code")
    @classmethod
    def known_code(cls, v: str) -> str:
        return _code(v)

    @field_validator("source_url")
    @classmethod
    def https_url(cls, v: str) -> str:
        v = v.strip()
        if not re.match(r"^https://[^\s/]+\.[^\s]+$", v):
            raise ValueError("Use the full https:// link to the official page or document")
        return v

    @field_validator("topics")
    @classmethod
    def known_topics(cls, v: List[str]) -> List[str]:
        bad = [t for t in v if t not in TOPICS]
        if bad:
            raise ValueError(f"Unknown topic(s): {', '.join(bad)}")
        return list(dict.fromkeys(v))

    @field_validator("effective_date")
    @classmethod
    def date_fmt(cls, v: Optional[str]) -> Optional[str]:
        if v in (None, ""):
            return None
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", v):
            raise ValueError("Use YYYY-MM-DD")
        return v


class ContentIn(BaseModel):
    text: str = Field(..., min_length=50, max_length=400_000)


def source_view(s: KnowledgeSource, with_chunks: bool = False) -> dict:
    out = {
        "id": s.id, "title": s.title, "jurisdiction_code": s.jurisdiction_code,
        "jurisdiction_name": JURISDICTIONS.get(s.jurisdiction_code), "department": s.department,
        "source_type": s.source_type, "is_official": s.is_official, "topics": s.topics or [],
        "source_url": s.source_url, "effective_date": s.effective_date, "status": s.status,
        "review_notes": s.review_notes, "content_version": s.content_version,
        "passages": len(s.chunks), "last_verified_at": s.last_verified_at,
        "created_by": s.created_by, "created_at": s.created_at, "updated_at": s.updated_at,
    }
    if with_chunks:
        out["chunks"] = [{"id": c.id, "index": c.chunk_index, "section_ref": c.section_ref, "content": c.content}
                         for c in s.chunks]
    return out


def get_source(db: Session, sid: str) -> KnowledgeSource:
    s = db.query(KnowledgeSource).filter(KnowledgeSource.id == sid).first()
    if not s:
        raise HTTPException(status_code=404, detail="Source not found")
    return s


def back_to_draft(db: Session, s: KnowledgeSource, admin: User, why: str) -> None:
    if s.status in ("approved", "pending_review", "outdated", "rejected"):
        audit.record(db, admin, "knowledge_source.reopened", "knowledge_source", s.id,
                     before={"status": s.status}, after={"status": "draft"}, reason=why)
        s.status = "draft"


@router.get("/meta")
def meta():
    return {"jurisdictions": JURISDICTIONS, "source_types": SOURCE_TYPES, "topics": TOPICS, "audiences": AUDIENCES}


@router.get("/overview")
def overview(db: Session = Depends(get_db)):
    def count(model, st):
        return db.query(model).filter(model.status == st).count()
    return {
        "sources_pending": count(KnowledgeSource, "pending_review"),
        "sources_approved": count(KnowledgeSource, "approved"),
        "faqs_pending": count(KnowledgeFaq, "pending_review"),
        "faqs_approved": count(KnowledgeFaq, "approved"),
        "checklists_draft": count(ChecklistTemplate, "draft"),
        "checklists_approved": count(ChecklistTemplate, "approved"),
        "search_engine": "fts5" if pw.fts_on(db) else "basic",
    }


@router.get("/sources")
def list_sources(status_filter: Optional[str] = Query(None, alias="status"), jurisdiction: Optional[str] = None,
                 db: Session = Depends(get_db)):
    q = db.query(KnowledgeSource)
    if status_filter:
        q = q.filter(KnowledgeSource.status == status_filter)
    if jurisdiction:
        q = q.filter(KnowledgeSource.jurisdiction_code == jurisdiction.upper())
    return [source_view(s) for s in q.order_by(KnowledgeSource.updated_at.desc()).all()]


@router.get("/sources/{sid}")
def read_source(sid: str, db: Session = Depends(get_db)):
    return source_view(get_source(db, sid), with_chunks=True)


@router.post("/sources", status_code=201)
def create_source(body: SourceIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    s = KnowledgeSource(**body.model_dump(), created_by=admin.id, status="draft")
    db.add(s)
    db.flush()
    audit.record(db, admin, "knowledge_source.created", "knowledge_source", s.id, after=body.model_dump())
    db.commit()
    db.refresh(s)
    return source_view(s)


@router.put("/sources/{sid}")
def update_source(sid: str, body: SourceIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    s = get_source(db, sid)
    before = {k: getattr(s, k) for k in body.model_dump()}
    for k, v in body.model_dump().items():
        setattr(s, k, v)
    back_to_draft(db, s, admin, "Details changed; needs to be checked again")
    audit.record(db, admin, "knowledge_source.updated", "knowledge_source", s.id, before=before, after=body.model_dump())
    db.commit()
    db.refresh(s)
    return source_view(s)


@router.post("/sources/{sid}/content")
def set_content(sid: str, body: ContentIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    """Paste the official text (copied from the source). It's split into quotable passages."""
    s = get_source(db, sid)
    n = pw.replace_content(db, s, body.text)
    if n == 0:
        raise HTTPException(status_code=400, detail="No usable text found.")
    back_to_draft(db, s, admin, "Text replaced; needs to be checked again")
    audit.record(db, admin, "knowledge_source.content_set", "knowledge_source", s.id,
                 after={"version": s.content_version, "passages": n, "characters": len(body.text)})
    db.commit()
    db.refresh(s)
    return source_view(s, with_chunks=True)


SOURCE_ACTIONS = {
    "submit": (("draft", "rejected"), "pending_review"),
    "approve": (("pending_review",), "approved"),
    "reject": (("pending_review",), "rejected"),
    "mark-outdated": (("approved",), "outdated"),
}


@router.post("/sources/{sid}/{action}")
def source_action(sid: str, action: Literal["submit", "approve", "reject", "mark-outdated"], body: ReasonIn,
                  admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    s = get_source(db, sid)
    allowed, target = SOURCE_ACTIONS[action]
    if s.status not in allowed:
        raise HTTPException(status_code=409, detail=f"Can't {action.replace('-', ' ')} a source that is {s.status.replace('_', ' ')}.")
    if action in ("submit", "approve") and not s.chunks:
        raise HTTPException(status_code=400, detail="Paste the source's text first.")
    before = {"status": s.status}
    s.status = target
    s.review_notes = body.reason.strip()
    if action == "approve":
        s.last_verified_at = now()
        s.verified_by = admin.id
    if target == "outdated":
        # FAQs citing it stop showing automatically (search filters on source status)
        pass
    audit.record(db, admin, f"knowledge_source.{action.replace('-', '_')}", "knowledge_source", s.id,
                 before=before, after={"status": target}, reason=body.reason.strip())
    db.commit()
    db.refresh(s)
    return source_view(s)


# ---------- FAQs ----------
class FaqIn(BaseModel):
    jurisdiction_code: str
    audience: Literal[AUDIENCES] = "all"  # type: ignore[valid-type]
    topic: Optional[str] = None
    question: str = Field(..., min_length=8, max_length=300)
    answer: str = Field(..., min_length=20, max_length=4000)
    source_id: str
    source_quote: Optional[str] = Field(None, max_length=2000)
    section_ref: Optional[str] = Field(None, max_length=160)

    @field_validator("jurisdiction_code")
    @classmethod
    def known_code(cls, v: str) -> str:
        return _code(v)

    @field_validator("topic")
    @classmethod
    def known_topic(cls, v):
        if v in (None, ""):
            return None
        if v not in TOPICS:
            raise ValueError("Unknown topic")
        return v


def faq_admin(f: KnowledgeFaq) -> dict:
    return {
        "id": f.id, "jurisdiction_code": f.jurisdiction_code, "audience": f.audience, "topic": f.topic,
        "question": f.question, "answer": f.answer, "source_id": f.source_id,
        "source_title": f.source.title if f.source else None,
        "source_status": f.source.status if f.source else None,
        "source_quote": f.source_quote, "section_ref": f.section_ref, "status": f.status,
        "review_notes": f.review_notes, "approved_at": f.approved_at, "updated_at": f.updated_at,
    }


def get_faq(db: Session, fid: str) -> KnowledgeFaq:
    f = db.query(KnowledgeFaq).filter(KnowledgeFaq.id == fid).first()
    if not f:
        raise HTTPException(status_code=404, detail="FAQ not found")
    return f


def check_faq_source(db: Session, body: FaqIn) -> KnowledgeSource:
    s = get_source(db, body.source_id)
    if s.jurisdiction_code not in (body.jurisdiction_code, "IN"):
        raise HTTPException(status_code=400, detail="The cited source is for a different state.")
    if body.source_quote:
        # The quote must really be in the source text, so the citation can't be invented
        norm = lambda t: re.sub(r"\s+", " ", t).strip().lower()
        if norm(body.source_quote) not in norm(" ".join(c.content for c in s.chunks)):
            raise HTTPException(status_code=400, detail="The quote wasn't found word-for-word in the source text.")
    return s


@router.get("/faqs")
def list_faqs(status_filter: Optional[str] = Query(None, alias="status"), jurisdiction: Optional[str] = None,
              db: Session = Depends(get_db)):
    q = db.query(KnowledgeFaq)
    if status_filter:
        q = q.filter(KnowledgeFaq.status == status_filter)
    if jurisdiction:
        q = q.filter(KnowledgeFaq.jurisdiction_code == jurisdiction.upper())
    return [faq_admin(f) for f in q.order_by(KnowledgeFaq.updated_at.desc()).all()]


@router.post("/faqs", status_code=201)
def create_faq(body: FaqIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    check_faq_source(db, body)
    f = KnowledgeFaq(**body.model_dump(), created_by=admin.id, status="draft")
    db.add(f)
    db.flush()
    audit.record(db, admin, "knowledge_faq.created", "knowledge_faq", f.id, after=body.model_dump())
    db.commit()
    db.refresh(f)
    return faq_admin(f)


@router.put("/faqs/{fid}")
def update_faq(fid: str, body: FaqIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    f = get_faq(db, fid)
    check_faq_source(db, body)
    before = {k: getattr(f, k) for k in body.model_dump()}
    for k, v in body.model_dump().items():
        setattr(f, k, v)
    if f.status in ("approved", "pending_review"):
        f.status = "draft"
    audit.record(db, admin, "knowledge_faq.updated", "knowledge_faq", f.id, before=before, after=body.model_dump())
    db.commit()
    db.refresh(f)
    return faq_admin(f)


@router.post("/faqs/{fid}/{action}")
def faq_action(fid: str, action: Literal["submit", "approve", "reject", "mark-outdated"], body: ReasonIn,
               admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    f = get_faq(db, fid)
    allowed, target = SOURCE_ACTIONS[action]
    if f.status not in allowed:
        raise HTTPException(status_code=409, detail=f"Can't {action.replace('-', ' ')} an FAQ that is {f.status.replace('_', ' ')}.")
    if action == "approve" and (not f.source or f.source.status != "approved"):
        raise HTTPException(status_code=400, detail="Approve the cited source first. An answer can only rest on an approved source.")
    before = {"status": f.status}
    f.status = target
    f.review_notes = body.reason.strip()
    if action == "approve":
        f.approved_by, f.approved_at = admin.id, now()
    audit.record(db, admin, f"knowledge_faq.{action.replace('-', '_')}", "knowledge_faq", f.id,
                 before=before, after={"status": target}, reason=body.reason.strip())
    db.commit()
    db.refresh(f)
    return faq_admin(f)


# ---------- checklist templates ----------
class ItemIn(BaseModel):
    key: str = Field(..., pattern=r"^[a-z0-9_]{2,40}$")
    label: str = Field(..., min_length=3, max_length=200)
    detail: Optional[str] = Field(None, max_length=600)
    source_id: Optional[str] = None


class TemplateIn(BaseModel):
    jurisdiction_code: str
    role: Literal["tenant", "owner", "broker"]
    title: str = Field(..., min_length=3, max_length=160)
    items: List[ItemIn] = Field(..., min_length=1, max_length=40)

    @field_validator("jurisdiction_code")
    @classmethod
    def known_code(cls, v: str) -> str:
        return _code(v)

    @field_validator("items")
    @classmethod
    def unique_keys(cls, v):
        keys = [i.key for i in v]
        if len(keys) != len(set(keys)):
            raise ValueError("Each item needs a different key")
        return v


def template_admin(db: Session, t: ChecklistTemplate) -> dict:
    ids = {i.get("source_id") for i in t.items or [] if i.get("source_id")}
    srcs = {s.id: s for s in db.query(KnowledgeSource).filter(KnowledgeSource.id.in_(ids or [""])).all()}
    return {
        "id": t.id, "jurisdiction_code": t.jurisdiction_code, "role": t.role, "title": t.title,
        "version": t.version, "status": t.status, "approved_at": t.approved_at, "updated_at": t.updated_at,
        "items": [{**i, "source_title": srcs[i["source_id"]].title if i.get("source_id") in srcs else None,
                   "source_status": srcs[i["source_id"]].status if i.get("source_id") in srcs else None}
                  for i in t.items or []],
    }


def get_template(db: Session, tid: str) -> ChecklistTemplate:
    t = db.query(ChecklistTemplate).filter(ChecklistTemplate.id == tid).first()
    if not t:
        raise HTTPException(status_code=404, detail="Checklist not found")
    return t


def check_items(db: Session, body: TemplateIn) -> None:
    for i in body.items:
        if i.source_id:
            s = db.query(KnowledgeSource).filter(KnowledgeSource.id == i.source_id).first()
            if not s or s.jurisdiction_code not in (body.jurisdiction_code, "IN"):
                raise HTTPException(status_code=400, detail=f"Item '{i.label}' cites a source from another state or one that doesn't exist.")


@router.get("/checklist-templates")
def list_templates(db: Session = Depends(get_db)):
    rows = db.query(ChecklistTemplate).order_by(ChecklistTemplate.updated_at.desc()).all()
    return [template_admin(db, t) for t in rows]


@router.post("/checklist-templates", status_code=201)
def create_template(body: TemplateIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    check_items(db, body)
    t = ChecklistTemplate(jurisdiction_code=body.jurisdiction_code, role=body.role, title=body.title,
                          items=[i.model_dump() for i in body.items], created_by=admin.id, status="draft")
    db.add(t)
    db.flush()
    audit.record(db, admin, "checklist_template.created", "checklist_template", t.id, after=body.model_dump())
    db.commit()
    db.refresh(t)
    return template_admin(db, t)


@router.put("/checklist-templates/{tid}")
def update_template(tid: str, body: TemplateIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    t = get_template(db, tid)
    if t.status != "draft":
        raise HTTPException(status_code=409, detail="Approved or retired checklists can't be edited. Create a new version instead.")
    check_items(db, body)
    before = {"title": t.title, "items": t.items}
    t.jurisdiction_code, t.role, t.title = body.jurisdiction_code, body.role, body.title
    t.items = [i.model_dump() for i in body.items]
    audit.record(db, admin, "checklist_template.updated", "checklist_template", t.id, before=before, after=body.model_dump())
    db.commit()
    db.refresh(t)
    return template_admin(db, t)


@router.post("/checklist-templates/{tid}/{action}")
def template_action(tid: str, action: Literal["approve", "retire"], body: ReasonIn,
                    admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    t = get_template(db, tid)
    if action == "approve":
        if t.status != "draft":
            raise HTTPException(status_code=409, detail="Only drafts can be approved.")
        for i in t.items or []:
            if i.get("source_id"):
                s = db.query(KnowledgeSource).filter(KnowledgeSource.id == i["source_id"]).first()
                if not s or s.status != "approved":
                    raise HTTPException(status_code=400, detail=f"Item '{i['label']}' cites a source that isn't approved yet.")
        # Only one live version per state + role: the previous one is retired
        prev = db.query(ChecklistTemplate).filter(
            ChecklistTemplate.status == "approved", ChecklistTemplate.jurisdiction_code == t.jurisdiction_code,
            ChecklistTemplate.role == t.role, ChecklistTemplate.id != t.id).all()
        for p in prev:
            p.status = "retired"
            audit.record(db, admin, "checklist_template.retire", "checklist_template", p.id,
                         before={"status": "approved"}, after={"status": "retired"}, reason=f"Replaced by a newer version ({t.id})")
        t.version = max([p.version for p in prev] + [t.version or 1]) + (1 if prev else 0)
        t.status, t.approved_by, t.approved_at = "approved", admin.id, now()
    else:
        if t.status != "approved":
            raise HTTPException(status_code=409, detail="Only approved checklists can be retired.")
        t.status = "retired"
    audit.record(db, admin, f"checklist_template.{action}", "checklist_template", t.id,
                 after={"status": t.status}, reason=body.reason.strip())
    db.commit()
    db.refresh(t)
    return template_admin(db, t)
