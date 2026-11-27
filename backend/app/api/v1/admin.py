"""
Admin API. EVERY route here is protected at router level by require_admin.
Every state-changing action writes an AdminAuditLog row in the same transaction.
No response ever includes password hashes.
"""
from datetime import datetime
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core import audit, storage
from app.core.database import get_db
from app.core.security import require_admin
from app.models.models import User, Property, Connection
from app.models.verification import (
    VerificationRequest,
    VerificationDocument,
    VerificationCheck,
    AdminAuditLog,
    Report,
    REVIEWABLE,
    CHECK_RESULTS,
)
from app.services import verification as svc

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)])


# ---------- shared ----------
def admin_user(user: User = Depends(require_admin)) -> User:
    return user


def not_found(what: str):
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"{what} not found")


def user_summary(u: Optional[User]) -> Optional[dict]:
    if not u:
        return None
    return {
        "id": u.id, "name": u.name, "email": u.email, "phone": u.phone, "role": u.role,
        "status": u.status, "identity_status": u.identity_status,
        "provider_profile": u.provider_profile, "created_at": u.created_at,
    }


class ReasonIn(BaseModel):
    reason: str = Field(..., min_length=3, max_length=2000)


class OptionalNoteIn(BaseModel):
    note: Optional[str] = Field(default=None, max_length=2000)


class CheckIn(BaseModel):
    result: Literal["not_started", "passed", "failed", "not_applicable"]
    notes: str = Field(..., min_length=3, max_length=2000)


class DocReviewIn(BaseModel):
    review_status: Literal["pending", "accepted", "rejected"]
    note: Optional[str] = Field(default=None, max_length=1000)


class ReportResolveIn(BaseModel):
    status: Literal["reviewing", "resolved", "dismissed"]
    note: str = Field(..., min_length=3, max_length=2000)


# ---------- dashboard ----------
@router.get("/metrics")
def metrics(db: Session = Depends(get_db)):
    def count_role(role):
        return db.query(func.count(User.id)).filter(User.role == role).scalar()

    return {
        "users_total": db.query(func.count(User.id)).filter(User.role != "admin").scalar(),
        "relocators": count_role("relocator"),
        "owners": count_role("owner"),
        "brokers": count_role("broker"),
        "properties_total": db.query(func.count(Property.id)).scalar(),
        "pending_verifications": db.query(func.count(VerificationRequest.id))
        .filter(VerificationRequest.status.in_(REVIEWABLE)).scalar(),
        "pending_identity": db.query(func.count(VerificationRequest.id))
        .filter(VerificationRequest.status.in_(REVIEWABLE), VerificationRequest.kind == "identity").scalar(),
        "pending_property": db.query(func.count(VerificationRequest.id))
        .filter(VerificationRequest.status.in_(REVIEWABLE), VerificationRequest.kind == "property").scalar(),
        "approved_listings": db.query(func.count(Property.id)).filter(Property.verification_status == "approved").scalar(),
        "rejected_listings": db.query(func.count(Property.id)).filter(Property.verification_status == "rejected").scalar(),
        "suspended_listings": db.query(func.count(Property.id)).filter(Property.moderation_status == "suspended").scalar(),
        "verified_identities": db.query(func.count(User.id)).filter(User.identity_status == "verified").scalar(),
        "open_reports": db.query(func.count(Report.id)).filter(Report.status.in_(("open", "reviewing"))).scalar(),
        "reported_properties": db.query(func.count(func.distinct(Report.target_id)))
        .filter(Report.target_type == "property", Report.status.in_(("open", "reviewing"))).scalar(),
        "suspended_accounts": db.query(func.count(User.id)).filter(User.status == "suspended").scalar(),
    }


# ---------- verification queue ----------
def request_row(r: VerificationRequest) -> dict:
    return {
        "id": r.id, "kind": r.kind, "status": r.status, "round": r.round,
        "applicant": user_summary(r.user),
        "applicant_role": r.applicant_role,
        "property_id": r.property_id,
        "property_title": r.property.title if r.property else None,
        "property_location": r.property.location if r.property else None,
        "document_count": len(r.documents),
        "submitted_at": r.submitted_at, "decided_at": r.decided_at, "created_at": r.created_at,
    }


@router.get("/verifications")
def list_verifications(
    status_filter: Optional[str] = Query(None, alias="status"),
    kind: Optional[Literal["identity", "property"]] = None,
    db: Session = Depends(get_db),
):
    q = db.query(VerificationRequest)
    if status_filter == "queue":
        q = q.filter(VerificationRequest.status.in_(REVIEWABLE))
    elif status_filter:
        q = q.filter(VerificationRequest.status == status_filter)
    else:
        q = q.filter(VerificationRequest.status != "draft")
    if kind:
        q = q.filter(VerificationRequest.kind == kind)
    # Oldest submission first so nobody waits forever
    rows = q.order_by(VerificationRequest.submitted_at.is_(None), VerificationRequest.submitted_at.asc()).all()
    return [request_row(r) for r in rows]


def get_req(db: Session, request_id: str) -> VerificationRequest:
    r = db.query(VerificationRequest).filter(VerificationRequest.id == request_id).first()
    if not r:
        not_found("Verification request")
    return r


def request_detail(db: Session, r: VerificationRequest) -> dict:
    prop = r.property
    history = (
        db.query(AdminAuditLog)
        .filter(AdminAuditLog.target_id.in_([r.id] + ([prop.id] if prop else [])))
        .order_by(AdminAuditLog.created_at.asc())
        .all()
    )
    required = set(svc.required_checks(r))
    order = svc.applicable_checks(r)
    return {
        **request_row(r),
        "declared_full_name": r.declared_full_name,
        "declared_owner_name": r.declared_owner_name,
        "declared_address": r.declared_address,
        "relationship_to_property": r.relationship_to_property,
        "applicant_notes": r.applicant_notes,
        "decision_reason": r.decision_reason,
        "info_requested": r.info_requested,
        "review_started_at": r.review_started_at,
        "property": None if not prop else {
            "id": prop.id, "title": prop.title, "location": prop.location, "city": prop.city,
            "property_type": prop.property_type, "price_per_month": prop.price_per_month,
            "deposit": prop.deposit, "owner_name": prop.owner_name, "owner_type": prop.owner_type,
            "photos": prop.photos or ([prop.image_src] if prop.image_src else []),
            "verification_status": prop.verification_status, "moderation_status": prop.moderation_status,
            "description": prop.description,
        },
        "documents": [
            {
                "id": d.id, "doc_type": d.doc_type, "original_filename": d.original_filename,
                "mime_type": d.mime_type, "size_bytes": d.size_bytes, "sha256": d.sha256, "round": d.round,
                "review_status": d.review_status, "reviewer_note": d.reviewer_note, "uploaded_at": d.uploaded_at,
            }
            for d in r.documents
        ],
        "checks": [
            {
                "check_type": c.check_type, "label": svc.CHECK_LABELS[c.check_type], "result": c.result,
                "notes": c.notes, "reviewed_by": c.reviewed_by, "reviewed_at": c.reviewed_at,
                "required": c.check_type in required, "explanation": svc.CHECK_EXPLANATIONS[c.check_type],
            }
            for c in sorted(r.checks, key=lambda c: order.index(c.check_type) if c.check_type in order else 99)
        ],
        "can_approve": r.status in REVIEWABLE and all(
            any(c.check_type == rc and c.result == "passed" for c in r.checks) for rc in required
        ),
        "history": [
            {"action": h.action, "actor_email": h.actor_email, "reason": h.reason,
             "after": h.after_json, "created_at": h.created_at}
            for h in history
        ],
    }


@router.get("/verifications/{request_id}")
def verification_detail(request_id: str, db: Session = Depends(get_db)):
    r = get_req(db, request_id)
    svc.ensure_checks(db, r)
    db.commit()
    return request_detail(db, r)


def _reviewable(r: VerificationRequest):
    if r.status not in REVIEWABLE:
        svc.conflict("This request isn't awaiting review.")


@router.post("/verifications/{request_id}/start-review")
def start_review(request_id: str, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    r = get_req(db, request_id)
    _reviewable(r)
    svc.ensure_checks(db, r)
    if r.status == "submitted":
        r.status = svc.derive_review_status(r)
        r.review_started_at = svc.now()
        svc.sync_subject(r)
        audit.record(db, admin, "verification.start_review", "verification_request", r.id,
                     before={"status": "submitted"}, after={"status": r.status})
    db.commit()
    return request_detail(db, r)


@router.put("/verifications/{request_id}/checks/{check_type}")
def set_check(request_id: str, check_type: str, body: CheckIn, admin: User = Depends(admin_user),
              db: Session = Depends(get_db)):
    r = get_req(db, request_id)
    _reviewable(r)
    checks = svc.ensure_checks(db, r)
    chk = checks.get(check_type)
    if chk is None:
        raise HTTPException(status_code=400, detail="That check doesn't apply to this request.")
    if check_type in svc.required_checks(r) and body.result == "not_applicable":
        raise HTTPException(status_code=400, detail="A required check can't be marked not applicable.")
    before = {"result": chk.result}
    chk.result = body.result
    chk.notes = body.notes.strip()
    chk.reviewed_by = admin.id
    chk.reviewed_at = svc.now()
    if r.review_started_at is None:
        r.review_started_at = svc.now()
    r.status = svc.derive_review_status(r)
    svc.sync_subject(r)
    audit.record(db, admin, f"verification.check.{check_type}", "verification_request", r.id,
                 before=before, after={"result": chk.result, "status": r.status}, reason=chk.notes)
    db.commit()
    return request_detail(db, r)


@router.put("/verifications/{request_id}/documents/{doc_id}")
def review_document(request_id: str, doc_id: str, body: DocReviewIn, admin: User = Depends(admin_user),
                    db: Session = Depends(get_db)):
    r = get_req(db, request_id)
    doc = next((d for d in r.documents if d.id == doc_id), None)
    if not doc:
        not_found("Document")
    if body.review_status == "rejected" and not (body.note or "").strip():
        raise HTTPException(status_code=400, detail="Please say why the document was rejected.")
    before = {"review_status": doc.review_status}
    doc.review_status = body.review_status
    doc.reviewer_note = (body.note or "").strip() or None
    audit.record(db, admin, "verification.document_review", "verification_request", r.id,
                 before=before, after={"document": doc.original_filename, "review_status": doc.review_status},
                 reason=doc.reviewer_note)
    db.commit()
    return request_detail(db, r)


@router.post("/verifications/{request_id}/request-info")
def request_info(request_id: str, body: ReasonIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    r = get_req(db, request_id)
    _reviewable(r)
    before = {"status": r.status}
    r.status = "more_info_required"
    r.info_requested = body.reason.strip()
    svc.sync_subject(r)
    audit.record(db, admin, "verification.request_info", "verification_request", r.id,
                 before=before, after={"status": r.status}, reason=r.info_requested)
    db.commit()
    return request_detail(db, r)


@router.post("/verifications/{request_id}/approve")
def approve(request_id: str, body: OptionalNoteIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    r = get_req(db, request_id)
    svc.assert_can_approve(r)
    before = {"status": r.status}
    r.status = "approved"
    r.decided_at = svc.now()
    r.decided_by = admin.id
    r.decision_reason = (body.note or "").strip() or None
    r.info_requested = None
    if r.kind == "identity":
        r.user.identity_status = "verified"
        r.user.identity_checked_at = r.decided_at
        r.user.identity_checked_by = admin.id
    svc.sync_subject(r)
    audit.record(db, admin, "verification.approve", "verification_request", r.id,
                 before=before, after={"status": "approved", "kind": r.kind}, reason=r.decision_reason)
    db.commit()
    return request_detail(db, r)


@router.post("/verifications/{request_id}/reject")
def reject(request_id: str, body: ReasonIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    r = get_req(db, request_id)
    _reviewable(r)
    before = {"status": r.status}
    r.status = "rejected"
    r.decided_at = svc.now()
    r.decided_by = admin.id
    r.decision_reason = body.reason.strip()
    svc.sync_subject(r)
    audit.record(db, admin, "verification.reject", "verification_request", r.id,
                 before=before, after={"status": "rejected"}, reason=r.decision_reason)
    db.commit()
    return request_detail(db, r)


@router.get("/documents/{doc_id}")
def view_document(doc_id: str, db: Session = Depends(get_db)):
    doc = db.query(VerificationDocument).filter(VerificationDocument.id == doc_id).first()
    if not doc:
        not_found("Document")
    path = storage.document_path(doc.request_id, doc.stored_name)
    return FileResponse(path, media_type=doc.mime_type, headers=storage.secure_file_headers(doc.original_filename))


# ---------- properties ----------
@router.get("/properties")
def list_properties(
    q: Optional[str] = None,
    verification: Optional[str] = None,
    moderation: Optional[Literal["visible", "suspended"]] = None,
    db: Session = Depends(get_db),
):
    query = db.query(Property)
    if q and q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(or_(Property.title.ilike(like), Property.location.ilike(like), Property.owner_name.ilike(like)))
    if verification:
        query = query.filter(Property.verification_status == verification)
    if moderation:
        query = query.filter(Property.moderation_status == moderation)
    props = query.order_by(Property.created_at.desc()).all()
    report_counts = dict(
        db.query(Report.target_id, func.count(Report.id))
        .filter(Report.target_type == "property", Report.status.in_(("open", "reviewing")))
        .group_by(Report.target_id).all()
    )
    return [
        {
            "id": p.id, "title": p.title, "location": p.location, "price_per_month": p.price_per_month,
            "owner_id": p.owner_id, "owner_name": p.owner_name, "owner_type": p.owner_type,
            "status": p.status, "verification_status": p.verification_status,
            "moderation_status": p.moderation_status, "moderation_reason": p.moderation_reason,
            "open_reports": report_counts.get(p.id, 0), "created_at": p.created_at,
        }
        for p in props
    ]


@router.get("/properties/{property_id}")
def property_detail(property_id: str, db: Session = Depends(get_db)):
    p = db.query(Property).filter(Property.id == property_id).first()
    if not p:
        not_found("Property")
    requests = (db.query(VerificationRequest).filter(VerificationRequest.property_id == p.id)
                .order_by(VerificationRequest.created_at.desc()).all())
    reports = db.query(Report).filter(Report.target_type == "property", Report.target_id == p.id).all()
    history = (db.query(AdminAuditLog)
               .filter(AdminAuditLog.target_id.in_([p.id] + [r.id for r in requests]))
               .order_by(AdminAuditLog.created_at.desc()).all())
    return {
        "property": {
            "id": p.id, "title": p.title, "location": p.location, "price_per_month": p.price_per_month,
            "deposit": p.deposit, "property_type": p.property_type, "description": p.description,
            "photos": p.photos or ([p.image_src] if p.image_src else []), "status": p.status,
            "verification_status": p.verification_status, "moderation_status": p.moderation_status,
            "moderation_reason": p.moderation_reason, "created_at": p.created_at,
        },
        "owner": user_summary(p.owner),
        "verification_requests": [request_row(r) for r in requests],
        "reports": [report_row(db, rep) for rep in reports],
        "history": [{"action": h.action, "actor_email": h.actor_email, "reason": h.reason,
                     "created_at": h.created_at} for h in history],
    }


@router.post("/properties/{property_id}/suspend")
def suspend_property(property_id: str, body: ReasonIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    p = db.query(Property).filter(Property.id == property_id).first()
    if not p:
        not_found("Property")
    if p.moderation_status == "suspended":
        svc.conflict("This listing is already suspended.")
    before = {"moderation_status": p.moderation_status}
    p.moderation_status = "suspended"
    p.moderation_reason = body.reason.strip()
    audit.record(db, admin, "property.suspend", "property", p.id, before=before,
                 after={"moderation_status": "suspended"}, reason=p.moderation_reason)
    db.commit()
    return property_detail(property_id, db)


@router.post("/properties/{property_id}/restore")
def restore_property(property_id: str, body: ReasonIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    p = db.query(Property).filter(Property.id == property_id).first()
    if not p:
        not_found("Property")
    if p.moderation_status != "suspended":
        svc.conflict("This listing isn't suspended.")
    p.moderation_status = "visible"
    p.moderation_reason = None
    audit.record(db, admin, "property.restore", "property", p.id, before={"moderation_status": "suspended"},
                 after={"moderation_status": "visible"}, reason=body.reason.strip())
    db.commit()
    return property_detail(property_id, db)


# ---------- users ----------
@router.get("/users")
def list_users(
    role: Optional[Literal["relocator", "owner", "broker", "admin"]] = None,
    status_filter: Optional[Literal["active", "suspended"]] = Query(None, alias="status"),
    identity: Optional[str] = None,
    q: Optional[str] = None,
    db: Session = Depends(get_db),
):
    query = db.query(User)
    if role:
        query = query.filter(User.role == role)
    if status_filter:
        query = query.filter(User.status == status_filter)
    if identity:
        query = query.filter(User.identity_status == identity)
    if q and q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(or_(User.name.ilike(like), User.email.ilike(like)))
    users = query.order_by(User.created_at.desc()).all()
    listing_counts = dict(db.query(Property.owner_id, func.count(Property.id)).group_by(Property.owner_id).all())
    report_counts = dict(
        db.query(Report.target_id, func.count(Report.id))
        .filter(Report.target_type == "user", Report.status.in_(("open", "reviewing")))
        .group_by(Report.target_id).all()
    )
    return [
        {**user_summary(u), "listings": listing_counts.get(u.id, 0), "open_reports": report_counts.get(u.id, 0),
         "suspended_reason": u.suspended_reason}
        for u in users
    ]


@router.get("/users/{user_id}")
def user_detail(user_id: str, db: Session = Depends(get_db)):
    u = db.query(User).filter(User.id == user_id).first()
    if not u:
        not_found("User")
    conns = db.query(Connection).filter(or_(Connection.from_user_id == u.id, Connection.to_user_id == u.id)).all()
    requests = (db.query(VerificationRequest).filter(VerificationRequest.user_id == u.id)
                .order_by(VerificationRequest.created_at.desc()).all())
    reports_against = db.query(Report).filter(Report.target_type == "user", Report.target_id == u.id).all()
    history = (db.query(AdminAuditLog)
               .filter(AdminAuditLog.target_id.in_([u.id] + [r.id for r in requests]))
               .order_by(AdminAuditLog.created_at.desc()).limit(50).all())
    return {
        "user": {**user_summary(u), "suspended_reason": u.suspended_reason, "suspended_at": u.suspended_at,
                 "identity_checked_at": u.identity_checked_at},
        "activity": {
            "listings": db.query(func.count(Property.id)).filter(Property.owner_id == u.id).scalar(),
            "connections_total": len(conns),
            "connections_accepted": sum(1 for c in conns if c.status == "accepted"),
            "reports_filed": db.query(func.count(Report.id)).filter(Report.reporter_id == u.id).scalar(),
        },
        "verification_requests": [request_row(r) for r in requests],
        "reports_against": [report_row(db, r) for r in reports_against],
        "history": [{"action": h.action, "actor_email": h.actor_email, "reason": h.reason,
                     "created_at": h.created_at} for h in history],
    }


@router.post("/users/{user_id}/suspend")
def suspend_user(user_id: str, body: ReasonIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    u = db.query(User).filter(User.id == user_id).first()
    if not u:
        not_found("User")
    if u.role == "admin":
        raise HTTPException(status_code=403, detail="Administrator accounts can't be suspended here.")
    if u.status == "suspended":
        svc.conflict("This account is already suspended.")
    u.status = "suspended"
    u.suspended_reason = body.reason.strip()
    u.suspended_at = svc.now()
    audit.record(db, admin, "user.suspend", "user", u.id, before={"status": "active"},
                 after={"status": "suspended"}, reason=u.suspended_reason)
    db.commit()
    return user_detail(user_id, db)


@router.post("/users/{user_id}/reactivate")
def reactivate_user(user_id: str, body: ReasonIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    u = db.query(User).filter(User.id == user_id).first()
    if not u:
        not_found("User")
    if u.status != "suspended":
        svc.conflict("This account isn't suspended.")
    u.status = "active"
    u.suspended_reason = None
    u.suspended_at = None
    audit.record(db, admin, "user.reactivate", "user", u.id, before={"status": "suspended"},
                 after={"status": "active"}, reason=body.reason.strip())
    db.commit()
    return user_detail(user_id, db)


# ---------- reports ----------
def report_row(db: Session, r: Report) -> dict:
    target_label = None
    if r.target_type == "property":
        p = db.query(Property).filter(Property.id == r.target_id).first()
        target_label = p.title if p else "(deleted listing)"
    elif r.target_type in ("review", "review_response"):
        from app.models.rental import Review, ReviewResponse
        if r.target_type == "review_response":
            resp = db.query(ReviewResponse).filter(ReviewResponse.id == r.target_id).first()
            rev = resp.review if resp else None
            target_label = f"Response to a {rev.subject_type} review" if rev else "(deleted response)"
        else:
            rev = db.query(Review).filter(Review.id == r.target_id).first()
            target_label = f"{rev.subject_type.capitalize()} review: “{rev.body[:60]}…”" if rev else "(deleted review)"
    else:
        u = db.query(User).filter(User.id == r.target_id).first()
        target_label = f"{u.name} ({u.role})" if u else "(deleted user)"
    return {
        "id": r.id, "target_type": r.target_type, "target_id": r.target_id, "target_label": target_label,
        "category": r.category, "details": r.details, "status": r.status,
        "reporter": user_summary(r.reporter), "resolution_note": r.resolution_note,
        "created_at": r.created_at, "resolved_at": r.resolved_at,
    }


@router.get("/reports")
def list_reports(
    status_filter: Optional[str] = Query(None, alias="status"),
    target_type: Optional[Literal["property", "user"]] = None,
    db: Session = Depends(get_db),
):
    q = db.query(Report)
    if status_filter == "active":
        q = q.filter(Report.status.in_(("open", "reviewing")))
    elif status_filter:
        q = q.filter(Report.status == status_filter)
    if target_type:
        q = q.filter(Report.target_type == target_type)
    return [report_row(db, r) for r in q.order_by(Report.created_at.desc()).all()]


@router.post("/reports/{report_id}/resolve")
def resolve_report(report_id: str, body: ReportResolveIn, admin: User = Depends(admin_user),
                   db: Session = Depends(get_db)):
    r = db.query(Report).filter(Report.id == report_id).first()
    if not r:
        not_found("Report")
    before = {"status": r.status}
    r.status = body.status
    r.resolution_note = body.note.strip()
    r.resolved_by = admin.id
    r.resolved_at = svc.now() if body.status in ("resolved", "dismissed") else None
    audit.record(db, admin, f"report.{body.status}", "report", r.id, before=before,
                 after={"status": r.status, "target": f"{r.target_type}:{r.target_id}"}, reason=r.resolution_note)
    db.commit()
    return report_row(db, r)


# ---------- audit log (read-only) ----------
@router.get("/audit-logs")
def audit_logs(
    action: Optional[str] = None,
    actor: Optional[str] = None,
    target_type: Optional[str] = None,
    limit: int = Query(200, ge=1, le=1000),
    db: Session = Depends(get_db),
):
    q = db.query(AdminAuditLog)
    if action:
        q = q.filter(AdminAuditLog.action.ilike(f"%{action}%"))
    if actor:
        q = q.filter(AdminAuditLog.actor_email.ilike(f"%{actor}%"))
    if target_type:
        q = q.filter(AdminAuditLog.target_type == target_type)
    return [
        {"id": h.id, "actor_email": h.actor_email, "action": h.action, "target_type": h.target_type,
         "target_id": h.target_id, "before": h.before_json, "after": h.after_json, "reason": h.reason,
         "created_at": h.created_at}
        for h in q.order_by(AdminAuditLog.created_at.desc()).limit(limit).all()
    ]
