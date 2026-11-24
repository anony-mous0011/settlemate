"""
Applicant-facing verification API.
  * Any user (relocator, owner, broker) can verify their identity.
  * Owners and brokers can verify each of their listings.
Users can only see and change their OWN requests and documents.
"""
from datetime import datetime
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.core import storage
from app.models.models import User, Property
from app.models.verification import (
    VerificationRequest,
    VerificationDocument,
    APPLICANT_EDITABLE,
    IDENTITY_DOC_TYPES,
    PROPERTY_DOC_TYPES,
)
from app.services import verification as svc

router = APIRouter(prefix="/verification", tags=["verification"])


# ---------- schemas ----------
class DocumentOut(BaseModel):
    id: str
    doc_type: str
    original_filename: str
    mime_type: str
    size_bytes: int
    round: int
    review_status: str
    reviewer_note: Optional[str] = None
    uploaded_at: datetime


class CheckOut(BaseModel):
    check_type: str
    label: str
    result: str
    required: bool


class RequestOut(BaseModel):
    id: str
    kind: str
    property_id: Optional[str] = None
    property_title: Optional[str] = None
    applicant_role: str
    status: str
    round: int
    declared_full_name: Optional[str] = None
    declared_owner_name: Optional[str] = None
    declared_address: Optional[str] = None
    relationship_to_property: Optional[str] = None
    applicant_notes: Optional[str] = None
    submitted_at: Optional[datetime] = None
    decided_at: Optional[datetime] = None
    decision_reason: Optional[str] = None
    info_requested: Optional[str] = None
    can_edit: bool
    documents: List[DocumentOut]
    checks: List[CheckOut]
    allowed_doc_types: List[str]


class Declarations(BaseModel):
    declared_full_name: Optional[str] = Field(default=None, max_length=255)
    declared_owner_name: Optional[str] = Field(default=None, max_length=255)
    declared_address: Optional[str] = Field(default=None, max_length=1000)
    relationship_to_property: Optional[Literal["owner", "authorised_agent", "property_manager"]] = None
    applicant_notes: Optional[str] = Field(default=None, max_length=2000)


class UploadIn(BaseModel):
    doc_type: str
    filename: str = Field(..., min_length=1, max_length=255)
    content_base64: str


class OverviewOut(BaseModel):
    identity_status: str
    identity: Optional[RequestOut] = None
    properties: List[dict]


# ---------- helpers ----------
def to_out(req: VerificationRequest) -> RequestOut:
    required = set(svc.required_checks(req))
    return RequestOut(
        id=req.id,
        kind=req.kind,
        property_id=req.property_id,
        property_title=req.property.title if req.property else None,
        applicant_role=req.applicant_role,
        status=req.status,
        round=req.round,
        declared_full_name=req.declared_full_name,
        declared_owner_name=req.declared_owner_name,
        declared_address=req.declared_address,
        relationship_to_property=req.relationship_to_property,
        applicant_notes=req.applicant_notes,
        submitted_at=req.submitted_at,
        decided_at=req.decided_at,
        decision_reason=req.decision_reason,
        info_requested=req.info_requested,
        can_edit=req.status in APPLICANT_EDITABLE,
        documents=[
            DocumentOut(
                id=d.id, doc_type=d.doc_type, original_filename=d.original_filename, mime_type=d.mime_type,
                size_bytes=d.size_bytes, round=d.round, review_status=d.review_status,
                reviewer_note=d.reviewer_note, uploaded_at=d.uploaded_at,
            )
            for d in req.documents
        ],
        # Applicants see results only; reviewer notes stay internal
        checks=[
            CheckOut(check_type=c.check_type, label=svc.CHECK_LABELS[c.check_type], result=c.result,
                     required=c.check_type in required)
            for c in sorted(req.checks, key=lambda c: svc.applicable_checks(req).index(c.check_type)
                            if c.check_type in svc.applicable_checks(req) else 99)
        ],
        allowed_doc_types=list(IDENTITY_DOC_TYPES if req.kind == "identity" else PROPERTY_DOC_TYPES),
    )


def latest_request(db: Session, user_id: str, kind: str, property_id: Optional[str] = None):
    q = db.query(VerificationRequest).filter(VerificationRequest.user_id == user_id, VerificationRequest.kind == kind)
    if property_id:
        q = q.filter(VerificationRequest.property_id == property_id)
    return q.order_by(VerificationRequest.created_at.desc()).first()


def own_request(db: Session, request_id: str, user: User) -> VerificationRequest:
    req = db.query(VerificationRequest).filter(VerificationRequest.id == request_id).first()
    # 404 (not 403) for other people's requests, so ids can't be probed
    if not req or req.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Verification request not found")
    return req


def editable(req: VerificationRequest) -> None:
    if req.status not in APPLICANT_EDITABLE:
        svc.conflict("This request is with our reviewers and can't be changed right now.")


# ---------- endpoints ----------
@router.get("/me", response_model=OverviewOut)
def my_verification(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    ident = latest_request(db, user.id, "identity")
    props = []
    if user.role in ("owner", "broker"):
        for p in db.query(Property).filter(Property.owner_id == user.id).order_by(Property.created_at.desc()).all():
            r = latest_request(db, user.id, "property", p.id)
            props.append({
                "property_id": p.id,
                "title": p.title,
                "location": p.location,
                "verification_status": p.verification_status,
                "moderation_status": p.moderation_status,
                "request_id": r.id if r else None,
            })
    return OverviewOut(identity_status=user.identity_status, identity=to_out(ident) if ident else None, properties=props)


@router.post("/identity", response_model=RequestOut)
def start_identity(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role == "admin":
        svc.conflict("Administrators don't need identity verification.")
    req = latest_request(db, user.id, "identity")
    if req is None or req.status == "approved" and user.identity_status != "verified":
        req = VerificationRequest(kind="identity", user_id=user.id, applicant_role=user.role,
                                  status="draft", declared_full_name=user.name)
        db.add(req)
        db.flush()
    svc.ensure_checks(db, req)
    db.commit()
    db.refresh(req)
    return to_out(req)


@router.post("/properties/{property_id}", response_model=RequestOut)
def start_property(property_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    prop = db.query(Property).filter(Property.id == property_id).first()
    if not prop or prop.owner_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Listing not found")
    if user.role not in ("owner", "broker"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only owners and brokers verify listings")
    req = latest_request(db, user.id, "property", property_id)
    if req is None:
        req = VerificationRequest(
            kind="property", user_id=user.id, property_id=prop.id, applicant_role=user.role, status="draft",
            declared_owner_name=user.name if user.role == "owner" else None,
            declared_address=prop.location,
            relationship_to_property="owner" if user.role == "owner" else "authorised_agent",
        )
        db.add(req)
        db.flush()
        prop.verification_status = "draft"
    svc.ensure_checks(db, req)
    db.commit()
    db.refresh(req)
    return to_out(req)


@router.get("/requests/{request_id}", response_model=RequestOut)
def get_request(request_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return to_out(own_request(db, request_id, user))


@router.put("/requests/{request_id}", response_model=RequestOut)
def update_declarations(request_id: str, body: Declarations, user: User = Depends(get_current_user),
                        db: Session = Depends(get_db)):
    req = own_request(db, request_id, user)
    editable(req)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(req, k, v.strip() if isinstance(v, str) else v)
    db.commit()
    db.refresh(req)
    return to_out(req)


@router.post("/requests/{request_id}/documents", response_model=RequestOut)
def upload_document(request_id: str, body: UploadIn, user: User = Depends(get_current_user),
                    db: Session = Depends(get_db)):
    req = own_request(db, request_id, user)
    editable(req)
    allowed = IDENTITY_DOC_TYPES if req.kind == "identity" else PROPERTY_DOC_TYPES
    if body.doc_type not in allowed:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Please choose a valid document type.")
    if sum(1 for d in req.documents if d.round == req.round) >= storage.MAX_DOCS_PER_ROUND:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST,
                            detail=f"You can upload up to {storage.MAX_DOCS_PER_ROUND} documents per submission.")
    data, mime, ext = storage.decode_and_validate(body.content_base64)
    stored_name, digest = storage.save_document(req.id, data, ext)
    db.add(VerificationDocument(
        request_id=req.id, uploaded_by=user.id, doc_type=body.doc_type,
        original_filename=body.filename.strip()[:255], stored_name=stored_name, mime_type=mime,
        size_bytes=len(data), sha256=digest, round=req.round,
    ))
    db.commit()
    db.refresh(req)
    return to_out(req)


@router.delete("/requests/{request_id}/documents/{doc_id}", response_model=RequestOut)
def delete_document(request_id: str, doc_id: str, user: User = Depends(get_current_user),
                    db: Session = Depends(get_db)):
    req = own_request(db, request_id, user)
    editable(req)
    doc = next((d for d in req.documents if d.id == doc_id), None)
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")
    if doc.round != req.round or doc.review_status != "pending":
        svc.conflict("Documents that were already reviewed are kept for the record. Upload a new one instead.")
    storage.delete_document_file(req.id, doc.stored_name)
    db.delete(doc)
    db.commit()
    db.refresh(req)
    return to_out(req)


@router.get("/documents/{doc_id}")
def view_own_document(doc_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    doc = db.query(VerificationDocument).filter(VerificationDocument.id == doc_id).first()
    if not doc or doc.request.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")
    path = storage.document_path(doc.request_id, doc.stored_name)
    return FileResponse(path, media_type=doc.mime_type, headers=storage.secure_file_headers(doc.original_filename))


@router.post("/requests/{request_id}/submit", response_model=RequestOut)
def submit(request_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    req = own_request(db, request_id, user)
    editable(req)
    if req.kind == "identity":
        if not (req.declared_full_name or "").strip():
            raise HTTPException(status_code=400, detail="Please enter your full name as it appears on your ID.")
        if not any(d.doc_type == "identity_proof" for d in req.documents):
            raise HTTPException(status_code=400, detail="Please upload a government ID (identity proof) before submitting.")
    else:
        if not (req.declared_owner_name or "").strip() or not (req.declared_address or "").strip():
            raise HTTPException(status_code=400, detail="Please enter the property owner's name and the full property address.")
        if req.applicant_role == "broker" and not any(
            d.doc_type in ("owner_authorisation", "power_of_attorney", "management_agreement") for d in req.documents
        ):
            raise HTTPException(status_code=400, detail="Brokers must upload the owner's authorisation, power of attorney or management agreement.")
        if not req.documents:
            raise HTTPException(status_code=400, detail="Please upload at least one supporting document.")

    was_submitted_before = req.submitted_at is not None
    if was_submitted_before and req.status in ("more_info_required", "rejected"):
        req.round += 1
        # Failed checks are re-reviewed on resubmission; passed checks remain passed
        for c in req.checks:
            if c.result == "failed":
                c.result = "not_started"
    req.status = "submitted"
    req.submitted_at = svc.now()
    req.decided_at = None
    req.decision_reason = None
    svc.ensure_checks(db, req)
    svc.sync_subject(req)
    db.commit()
    db.refresh(req)
    return to_out(req)
