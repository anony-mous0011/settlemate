"""
AI rent-agreement assistant (Google Gemini).

  * Review: upload an agreement (with explicit consent) -> plain-language clause review -> follow-up questions.
  * Draft:  enter the deal details -> a first draft to discuss, revise and download.
  * Evidence: a tenant (or the owner/broker) can share an uploaded agreement with SettleMate so an admin can
    verify the tenancy. The admin decides; the AI only summarises.

Safety rules (docs/RENTAL_TRUST_PLAN.md):
  * Nothing is sent to the AI without consent; files are private and deleted after RETENTION_DAYS.
  * The assistant never says an agreement is legally valid and gives no legal advice.
  * Legal rules are NOT written into the prompts. The AI may only cite passages from the admin-approved
    Paperwork library, and must otherwise tell the user to check with the authority or a lawyer.
  * ID numbers (Aadhaar, PAN, ...) are redacted from every AI answer.
"""
import base64
from datetime import datetime, timedelta, timezone
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core import storage
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.agreements import CONSENT_VERSION, RETENTION_DAYS, AgreementCase
from app.models.models import User
from app.models.paperwork import JURISDICTIONS
from app.models.rental import Tenancy
from app.services import ai
from app.services import paperwork as pw
from app.services import rental as rsvc

router = APIRouter(prefix="/agreements", tags=["agreements"])

MAX_TURNS = 30            # questions per agreement
DAILY_AI_CALLS = 40       # per user per 24 h, to keep costs predictable
DISCLAIMER = ("AI-generated explanation for general information only. It is not legal advice and does not mean the "
              "agreement is valid or complete. Check stamp duty, registration and any doubts with the relevant "
              "authority or a lawyer before you sign or pay.")


def now():
    return datetime.now(timezone.utc)


def aware(dt):
    return dt if dt is None or dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def role_word(user: User) -> str:
    return {"relocator": "tenant", "owner": "property owner", "broker": "broker"}.get(user.role, "user")


# ---------- housekeeping ----------
def purge_expired(db: Session) -> None:
    """Delete agreements past their retention date (files and records)."""
    for c in db.query(AgreementCase).filter(AgreementCase.delete_after.isnot(None)).all():
        if aware(c.delete_after) <= now():
            if c.stored_name:
                storage.delete_agreement_file(c.user_id, c.stored_name)
            db.delete(c)
    db.commit()


def ai_calls_today(db: Session, user: User) -> int:
    since = now() - timedelta(hours=24)
    n = 0
    for c in db.query(AgreementCase).filter(AgreementCase.user_id == user.id).all():
        if aware(c.created_at) >= since:
            n += 1
        n += sum(1 for m in (c.messages or []) if m.get("role") == "user" and m.get("at", "") >= since.isoformat())
    return n


def check_quota(db: Session, user: User) -> None:
    if not ai.enabled():
        raise HTTPException(status_code=503, detail="The AI assistant isn't set up yet. An admin needs to add GEMINI_API_KEY on the server.")
    if ai_calls_today(db, user) >= DAILY_AI_CALLS:
        raise HTTPException(status_code=429, detail=f"You've used the assistant {DAILY_AI_CALLS} times in the last 24 hours. Please try again later.")


def references(db: Session, jurisdiction: Optional[str]) -> str:
    """Approved library passages the AI may cite. Empty library -> the AI must not state legal rules."""
    if not jurisdiction or jurisdiction not in JURISDICTIONS:
        return "REFERENCE SOURCES: none provided."
    seen, lines = set(), []
    for q in ("security deposit refund", "notice period termination", "registration stamp duty", "rent increase revision",
              "maintenance repairs", "police verification tenant", "eviction"):
        res = pw.search(db, q, jurisdiction, None)
        for f in res["faqs"]:
            if f["id"] not in seen:
                seen.add(f["id"])
                c = f["citation"]
                lines.append(f'[S{len(lines) + 1}] {c["title"]} ({c["jurisdiction_name"]}{", " + c["section"] if c["section"] else ""}) – {f["answer"]}')
        for p in res["passages"]:
            if p["id"] not in seen:
                seen.add(p["id"])
                c = p["citation"]
                lines.append(f'[S{len(lines) + 1}] {c["title"]} ({c["jurisdiction_name"]}{", " + c["section"] if c["section"] else ""}) – "{p["excerpt"][:900]}"')
        if len(lines) >= 8:
            break
    if not lines:
        return "REFERENCE SOURCES: none have been approved for this state yet."
    return "REFERENCE SOURCES (approved by SettleMate; cite as [S1], [S2] ...):\n" + "\n".join(lines)


BASE_RULES = """You are SettleMate's rental agreement assistant for people renting homes in India.
Rules you must always follow:
- Explain in plain, friendly English. Short sentences. No legal jargon without explaining it.
- You are not a lawyer. Never say an agreement is legally valid, enforceable, complete or "safe to sign".
- Do NOT state what any law, act or rule requires from your own knowledge. You may mention a legal point ONLY if it
  appears in the REFERENCE SOURCES below, and then cite it like [S1]. Otherwise say the user should check with the
  local rent authority / sub-registrar or a lawyer.
- Never repeat identity or bank numbers (Aadhaar, PAN, passport, voter ID, bank account). Write [ID number removed].
- Point out unclear, one-sided or missing terms neutrally, and suggest questions the user could ask the other side.
- If the document is not a rent / lease / leave-and-licence agreement, say so and stop.
- Write plain text only: no Markdown, no asterisks or # headings. Use "- " for lists.
"""


def plain(text: str) -> str:
    """Chat bubbles show plain text: drop any leftover Markdown emphasis and turn bullets into dashes."""
    import re
    text = re.sub(r"\*\*\*+", "", text)
    text = re.sub(r"\*\*(.+?)\*\*", r"\1", text)
    text = re.sub(r"(?m)^\s*[*•]\s+", "- ", text)
    text = re.sub(r"(?<!\w)\*(\S[^*\n]*?)\*(?!\w)", r"\1", text)
    text = re.sub(r"(?m)^#{1,6}\s*", "", text)
    return text.strip()


REVIEW_SCHEMA = """Return ONLY a JSON object with these keys:
{
 "is_rent_agreement": true/false,
 "document_type": "short description, e.g. 11-month leave and licence agreement",
 "summary": "3-5 sentence plain-language overview",
 "key_terms": [{"label": "Monthly rent", "value": "..."}],   // rent, deposit, start, end/duration, notice, lock-in, rent increase, maintenance, utilities, permitted occupants – only what the document says; use "Not mentioned" if absent
 "clauses": [{"title": "...", "plain_english": "...", "attention": "ok" | "check" | "unclear", "note": "why, or what to ask"}],
 "questions_to_ask": ["..."],
 "missing_items": ["things commonly agreed in writing that this document does not cover"],
 "parties": {"owner_names": ["..."], "tenant_names": ["..."]},
 "area": "locality and city only, never the house number",
 "start_date": "as written or null", "end_date": "as written or null"
}"""


# ---------- views ----------
def case_view(c: AgreementCase, full: bool = True) -> dict:
    out = {
        "id": c.id, "kind": c.kind, "title": c.title, "jurisdiction": c.jurisdiction_code,
        "original_filename": c.original_filename, "has_file": bool(c.stored_name),
        "created_at": c.created_at, "updated_at": c.updated_at,
        "delete_after": c.delete_after,
        "tenancy_id": c.tenancy_id, "shared_with_admin_at": c.shared_with_admin_at,
        "tenancy_verified": bool(c.tenancy and c.tenancy.admin_verified),
        "turns_left": max(0, MAX_TURNS - sum(1 for m in (c.messages or []) if m.get("role") == "user")),
        "disclaimer": DISCLAIMER,
    }
    if full:
        out.update({"analysis": c.analysis, "draft_inputs": c.draft_inputs, "draft_text": c.draft_text,
                    "messages": c.messages or []})
    return out


def own_case(db: Session, cid: str, user: User) -> AgreementCase:
    c = db.query(AgreementCase).filter(AgreementCase.id == cid, AgreementCase.user_id == user.id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Agreement not found")
    return c


def file_b64(c: AgreementCase) -> str:
    return base64.b64encode(storage.agreement_path(c.user_id, c.stored_name).read_bytes()).decode()


# ---------- endpoints ----------
@router.get("/status")
def assistant_status(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"enabled": ai.enabled(), "calls_left_today": max(0, DAILY_AI_CALLS - ai_calls_today(db, user)),
            "retention_days": RETENTION_DAYS, "consent_version": CONSENT_VERSION, "disclaimer": DISCLAIMER}


@router.get("/mine")
def my_cases(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    purge_expired(db)
    rows = db.query(AgreementCase).filter(AgreementCase.user_id == user.id).order_by(AgreementCase.updated_at.desc()).all()
    return [case_view(c, full=False) for c in rows]


@router.get("/{cid}")
def read_case(cid: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    purge_expired(db)
    return case_view(own_case(db, cid, user))


class ReviewIn(BaseModel):
    filename: str = Field(..., min_length=1, max_length=255)
    content_base64: str
    jurisdiction: Optional[str] = None
    consent: bool


@router.post("/reviews", status_code=status.HTTP_201_CREATED)
def create_review(body: ReviewIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if body.consent is not True:
        raise HTTPException(status_code=400, detail="Please agree to the AI processing notice first.")
    check_quota(db, user)
    data, mime, ext = storage.decode_and_validate(body.content_base64)  # PDF/JPG/PNG, 5 MB, EXIF stripped
    code = (body.jurisdiction or "").upper() or None
    system = BASE_RULES + "\n" + references(db, code) + "\n\n" + REVIEW_SCHEMA
    prompt = (f"I am a {role_word(user)}. Please review this rental agreement for me"
              f"{' (the flat is in ' + JURISDICTIONS[code] + ')' if code in JURISDICTIONS else ''}.")
    analysis = ai.generate_json(system, [{"role": "user", "parts": [ai.file_part(mime, base64.b64encode(data).decode()), {"text": prompt}]}])
    stored, digest = storage.save_agreement_file(user.id, data, ext)
    title = (analysis.get("document_type") or "Rent agreement")[:160]
    c = AgreementCase(user_id=user.id, kind="review", title=title, jurisdiction_code=code,
                      original_filename=body.filename[:255], stored_name=stored, mime_type=mime, size_bytes=len(data),
                      sha256=digest, consent_version=CONSENT_VERSION, consented_at=now(), analysis=analysis,
                      messages=[], model=ai.model_name(), delete_after=now() + timedelta(days=RETENTION_DAYS))
    db.add(c)
    db.commit()
    db.refresh(c)
    return case_view(c)


DRAFT_SCHEMA = """Return ONLY a JSON object:
{
 "title": "e.g. Rent Agreement – 2BHK, Karol Bagh",
 "draft": "the full agreement as plain text with numbered clauses. Use [__________] for anything the user did not give you, including ID proof details (never invent or show ID numbers). Include a parties section, property, term, rent and payment, security deposit and refund, maintenance and utilities, use and occupants, entry and inspection, notice and termination, lock-in (if any), handover condition, and signature/witness blocks.",
 "blanks_to_fill": ["..."],
 "points_to_check": ["things the parties should confirm or get advice on, e.g. stamp duty and registration for this state – without stating the law unless it is in the REFERENCE SOURCES"]
}"""


class DraftIn(BaseModel):
    jurisdiction: str
    agreement_type: Literal["rent_agreement", "leave_and_licence"] = "rent_agreement"
    owner_name: str = Field(..., min_length=2, max_length=120)
    tenant_names: List[str] = Field(..., min_length=1, max_length=6)
    property_address: str = Field(..., min_length=5, max_length=300)
    monthly_rent: int = Field(..., gt=0, lt=10_000_000)
    security_deposit: int = Field(..., ge=0, lt=100_000_000)
    start_date: str = Field(..., max_length=20)
    duration_months: int = Field(..., ge=1, le=60)
    notice_months: int = Field(1, ge=0, le=12)
    lock_in_months: int = Field(0, ge=0, le=60)
    rent_increase_percent: Optional[float] = Field(None, ge=0, le=50)
    maintenance_by: Literal["owner", "tenant", "shared", "not_decided"] = "not_decided"
    utilities_by: Literal["owner", "tenant", "shared", "not_decided"] = "tenant"
    furnishing: Optional[str] = Field(None, max_length=500)
    extra_terms: Optional[str] = Field(None, max_length=1500)


@router.post("/drafts", status_code=status.HTTP_201_CREATED)
def create_draft(body: DraftIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    check_quota(db, user)
    code = body.jurisdiction.upper()
    if code not in JURISDICTIONS:
        raise HTTPException(status_code=400, detail="Unknown state or region.")
    system = (BASE_RULES + "\nYou are now preparing a FIRST DRAFT for discussion between the parties. Keep it balanced and "
              "fair to both sides, simple and readable. Put this line at the very top of the draft: "
              "'DRAFT FOR DISCUSSION – not legal advice. Have it checked before signing.'\n"
              + references(db, code) + "\n\n" + DRAFT_SCHEMA)
    details = body.model_dump()
    details["state"] = JURISDICTIONS[code]
    out = ai.generate_json(system, [{"role": "user", "parts": [{"text": f"I am a {role_word(user)}. Please draft an agreement with these details:\n{details}"}]}],
                           max_tokens=8000)
    draft = (out.get("draft") or "").strip()
    if len(draft) < 200:
        raise HTTPException(status_code=502, detail="The AI returned an incomplete draft. Please try again.")
    c = AgreementCase(user_id=user.id, kind="draft", title=(out.get("title") or "Rent agreement draft")[:160],
                      jurisdiction_code=code, consent_version=CONSENT_VERSION, consented_at=now(),
                      analysis={"blanks_to_fill": out.get("blanks_to_fill") or [], "points_to_check": out.get("points_to_check") or []},
                      draft_inputs=details, draft_text=draft, messages=[], model=ai.model_name(),
                      delete_after=now() + timedelta(days=30))
    db.add(c)
    db.commit()
    db.refresh(c)
    return case_view(c)


class DraftEdit(BaseModel):
    draft_text: str = Field(..., min_length=50, max_length=60_000)


@router.put("/{cid}/draft")
def save_draft(cid: str, body: DraftEdit, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = own_case(db, cid, user)
    if c.kind != "draft":
        raise HTTPException(status_code=400, detail="Only drafts can be edited.")
    c.draft_text = ai.redact(body.draft_text)
    db.commit()
    db.refresh(c)
    return case_view(c)


class AskIn(BaseModel):
    text: str = Field(..., min_length=2, max_length=1500)


@router.post("/{cid}/messages")
def ask(cid: str, body: AskIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = own_case(db, cid, user)
    if sum(1 for m in (c.messages or []) if m.get("role") == "user") >= MAX_TURNS:
        raise HTTPException(status_code=429, detail="This conversation is full. Start a new review to keep asking.")
    check_quota(db, user)
    history = []
    for m in (c.messages or [])[-12:]:
        history.append({"role": "user" if m["role"] == "user" else "model", "parts": [{"text": m["text"]}]})
    if c.kind == "review":
        system = BASE_RULES + "\n" + references(db, c.jurisdiction_code) + "\nAnswer the user's question about the attached agreement in under 200 words. Quote the relevant clause briefly when helpful."
        first = {"role": "user", "parts": [ai.file_part(c.mime_type, file_b64(c)), {"text": "This is my agreement."}]}
        ack = {"role": "model", "parts": [{"text": "I've read it. Summary: " + str((c.analysis or {}).get("summary", ""))}]}
        contents = [first, ack] + history + [{"role": "user", "parts": [{"text": body.text}]}]
        reply, revised = plain(ai.generate(system, contents, max_tokens=1500)), None
    else:
        system = (BASE_RULES + "\n" + references(db, c.jurisdiction_code) +
                  "\nYou are helping edit a draft agreement. If the user asks for a change, apply it. Return ONLY JSON: "
                  '{"reply": "short explanation of what you changed or your answer", "revised_draft": "the full updated draft, or null if nothing changed"}')
        first = {"role": "user", "parts": [{"text": "Current draft:\n\n" + (c.draft_text or "")}]}
        ack = {"role": "model", "parts": [{"text": "Got it. What would you like to change or ask?"}]}
        out = ai.generate_json(system, [first, ack] + history + [{"role": "user", "parts": [{"text": body.text}]}], max_tokens=9000)
        reply = plain(str(out.get("reply") or "Done."))
        revised = out.get("revised_draft")
        if isinstance(revised, str) and len(revised.strip()) > 200:
            c.draft_text = revised.strip()
        else:
            revised = None
    msgs = list(c.messages or [])
    at = now().isoformat()
    msgs.append({"role": "user", "text": body.text, "at": at})
    msgs.append({"role": "assistant", "text": reply, "at": at, "revised": bool(revised)})
    c.messages = msgs
    db.commit()
    db.refresh(c)
    return case_view(c)


@router.delete("/{cid}")
def delete_case(cid: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = own_case(db, cid, user)
    if c.stored_name:
        storage.delete_agreement_file(c.user_id, c.stored_name)
    db.delete(c)
    db.commit()
    return {"id": cid, "deleted": True}


@router.get("/{cid}/file")
def view_file(cid: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """The uploader can always open it; an admin only when it was shared as tenancy evidence."""
    c = db.query(AgreementCase).filter(AgreementCase.id == cid).first()
    if not c or not c.stored_name:
        raise HTTPException(status_code=404, detail="File not found")
    if c.user_id != user.id and not (user.role == "admin" and c.shared_with_admin_at):
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(storage.agreement_path(c.user_id, c.stored_name), media_type=c.mime_type,
                        headers=storage.secure_file_headers(c.original_filename or "agreement"))


# ---------- tenancy evidence ----------
class EvidenceIn(BaseModel):
    tenancy_id: str


@router.post("/{cid}/evidence")
def share_as_evidence(cid: str, body: EvidenceIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = own_case(db, cid, user)
    if c.kind != "review" or not c.stored_name:
        raise HTTPException(status_code=400, detail="Upload the signed agreement first.")
    t = db.query(Tenancy).filter(Tenancy.id == body.tenancy_id).first()
    if not t or not rsvc.is_participant(t, user.id) or t.status in ("cancelled",):
        raise HTTPException(status_code=404, detail="Tenancy not found")
    # One piece of evidence per person per tenancy: replace an older one
    for old in db.query(AgreementCase).filter(AgreementCase.tenancy_id == t.id, AgreementCase.user_id == user.id,
                                              AgreementCase.id != c.id).all():
        old.tenancy_id, old.shared_with_admin_at = None, None
        old.delete_after = now() + timedelta(days=RETENTION_DAYS)
    c.tenancy_id, c.shared_with_admin_at, c.delete_after = t.id, now(), None  # kept until an admin has decided
    db.commit()
    db.refresh(c)
    return case_view(c)


@router.delete("/{cid}/evidence")
def withdraw_evidence(cid: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = own_case(db, cid, user)
    c.tenancy_id, c.shared_with_admin_at = None, None
    c.delete_after = now() + timedelta(days=RETENTION_DAYS)
    db.commit()
    db.refresh(c)
    return case_view(c)


def evidence_for_admin(db: Session, t: Tenancy) -> list:
    """What an admin sees on a tenancy: who shared an agreement, and the AI's extracted names/dates to compare."""
    out = []
    for c in db.query(AgreementCase).filter(AgreementCase.tenancy_id == t.id, AgreementCase.shared_with_admin_at.isnot(None)).all():
        a = c.analysis or {}
        out.append({"id": c.id, "uploaded_by": c.user_id, "filename": c.original_filename, "shared_at": c.shared_with_admin_at,
                    "extracted": {"parties": a.get("parties"), "area": a.get("area"), "start_date": a.get("start_date"),
                                  "end_date": a.get("end_date"), "is_rent_agreement": a.get("is_rent_agreement")}})
    return out


def after_admin_decision(db: Session, t: Tenancy) -> None:
    """Once an admin has decided, evidence is kept 30 more days for disputes, then deleted."""
    for c in db.query(AgreementCase).filter(AgreementCase.tenancy_id == t.id).all():
        c.delete_after = now() + timedelta(days=30)
