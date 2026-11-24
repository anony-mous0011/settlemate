"""
Trust & safety models: verification requests, documents, checks, audit log, reports.
"""
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, BigInteger, DateTime, ForeignKey, UniqueConstraint, JSON, Text
from sqlalchemy.orm import relationship
from app.core.database import Base
from app.models.models import generate_uuid


def utcnow():
    return datetime.now(timezone.utc)


# ---- Workflow vocabulary (single source of truth, reused by the API) ----
REQUEST_KINDS = ("identity", "property")

PROPERTY_STATUSES = (
    "draft", "submitted", "pending_review", "identity_checked", "ownership_reviewed",
    "authority_reviewed", "approved", "rejected", "more_info_required", "suspended",
)
IDENTITY_STATUSES = ("draft", "submitted", "pending_review", "approved", "rejected", "more_info_required")
# States in which the applicant may edit documents/declarations and (re)submit
APPLICANT_EDITABLE = ("draft", "more_info_required", "rejected")
# States an admin works on
REVIEWABLE = ("submitted", "pending_review", "identity_checked", "ownership_reviewed", "authority_reviewed")

CHECK_TYPES = ("identity", "ownership_documents", "listing_authority", "physical_inspection")
CHECK_RESULTS = ("not_started", "passed", "failed", "not_applicable")

IDENTITY_DOC_TYPES = ("identity_proof", "address_proof", "student_id", "employment_proof", "other")
PROPERTY_DOC_TYPES = (
    "sale_deed", "conveyance_deed", "allotment_letter", "possession_letter", "property_tax_record",
    "municipal_record", "owner_authorisation", "power_of_attorney", "management_agreement",
    "owner_identity_proof", "other",
)


class VerificationRequest(Base):
    """
    One verification case.
      kind="identity": verifies a person (relocator, owner or broker).
      kind="property": verifies a listing's ownership (owners) or listing authority (brokers).
    """
    __tablename__ = "verification_requests"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    kind = Column(String(20), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    property_id = Column(String(36), ForeignKey("properties.id", ondelete="CASCADE"), nullable=True, index=True)
    applicant_role = Column(String(20), nullable=False)
    status = Column(String(30), default="draft", nullable=False, index=True)
    round = Column(Integer, default=1, nullable=False)
    # Applicant declarations
    declared_full_name = Column(String(255), nullable=True)
    declared_owner_name = Column(String(255), nullable=True)
    declared_address = Column(Text, nullable=True)
    relationship_to_property = Column(String(30), nullable=True)  # owner, authorised_agent, property_manager
    applicant_notes = Column(Text, nullable=True)
    # Review outcome
    submitted_at = Column(DateTime, nullable=True)
    review_started_at = Column(DateTime, nullable=True)
    decided_at = Column(DateTime, nullable=True)
    decided_by = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    decision_reason = Column(Text, nullable=True)
    info_requested = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    user = relationship("User", foreign_keys=[user_id])
    property = relationship("Property", foreign_keys=[property_id])
    documents = relationship(
        "VerificationDocument", back_populates="request", cascade="all, delete-orphan",
        order_by="VerificationDocument.uploaded_at",
    )
    checks = relationship("VerificationCheck", back_populates="request", cascade="all, delete-orphan")


class VerificationDocument(Base):
    __tablename__ = "verification_documents"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    request_id = Column(String(36), ForeignKey("verification_requests.id", ondelete="CASCADE"), nullable=False, index=True)
    uploaded_by = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    doc_type = Column(String(40), nullable=False)
    original_filename = Column(String(255), nullable=False)
    stored_name = Column(String(80), nullable=False)  # random UUID name; never derived from user input
    mime_type = Column(String(50), nullable=False)
    size_bytes = Column(BigInteger, nullable=False)
    sha256 = Column(String(64), nullable=False)
    round = Column(Integer, default=1, nullable=False)
    review_status = Column(String(20), default="pending", nullable=False)  # pending, accepted, rejected
    reviewer_note = Column(Text, nullable=True)
    uploaded_at = Column(DateTime, default=utcnow, nullable=False)

    request = relationship("VerificationRequest", back_populates="documents")


class VerificationCheck(Base):
    __tablename__ = "verification_checks"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    request_id = Column(String(36), ForeignKey("verification_requests.id", ondelete="CASCADE"), nullable=False, index=True)
    check_type = Column(String(30), nullable=False)
    result = Column(String(20), default="not_started", nullable=False)
    notes = Column(Text, nullable=True)
    reviewed_by = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reviewed_at = Column(DateTime, nullable=True)

    __table_args__ = (UniqueConstraint("request_id", "check_type", name="uq_request_check"),)

    request = relationship("VerificationRequest", back_populates="checks")


class AdminAuditLog(Base):
    """Append-only record of admin actions (SQLite triggers block UPDATE/DELETE)."""
    __tablename__ = "admin_audit_logs"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    actor_id = Column(String(36), nullable=False, index=True)
    actor_email = Column(String(255), nullable=False)
    action = Column(String(60), nullable=False, index=True)
    target_type = Column(String(30), nullable=False)
    target_id = Column(String(36), nullable=False, index=True)
    before_json = Column(JSON, nullable=True)
    after_json = Column(JSON, nullable=True)
    reason = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False, index=True)


class Report(Base):
    """A user's report about a property or another user."""
    __tablename__ = "reports"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    reporter_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    target_type = Column(String(20), nullable=False)  # property, user
    target_id = Column(String(36), nullable=False, index=True)
    category = Column(String(40), nullable=False)
    details = Column(Text, nullable=True)
    status = Column(String(20), default="open", nullable=False, index=True)  # open, reviewing, resolved, dismissed
    resolved_by = Column(String(36), nullable=True)
    resolution_note = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    resolved_at = Column(DateTime, nullable=True)

    reporter = relationship("User", foreign_keys=[reporter_id])
