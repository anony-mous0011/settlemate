"""
Rent agreement assistant (Gemini). Two kinds of record:
  * review – a user uploads their agreement; the AI explains clauses and answers questions.
             A tenant can also share it with SettleMate as evidence for their tenancy.
  * draft  – an owner/broker (or tenant) gets a first draft of an agreement to discuss and edit.
Uploaded files are private and deleted automatically after the retention period.
"""
from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import relationship
from app.core.database import Base
from app.models.models import generate_uuid

CONSENT_VERSION = "agreement-ai-v1"
RETENTION_DAYS = 7


def utcnow():
    return datetime.now(timezone.utc)


class AgreementCase(Base):
    __tablename__ = "agreement_cases"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    kind = Column(String(10), nullable=False)  # review | draft
    title = Column(String(160), nullable=False)
    jurisdiction_code = Column(String(4), nullable=True)
    # uploaded file (review only)
    original_filename = Column(String(255), nullable=True)
    stored_name = Column(String(80), nullable=True)
    mime_type = Column(String(50), nullable=True)
    size_bytes = Column(Integer, nullable=True)
    sha256 = Column(String(64), nullable=True)
    consent_version = Column(String(30), nullable=False)
    consented_at = Column(DateTime, nullable=False)
    # AI output
    analysis = Column(JSON, nullable=True)        # structured clause review
    draft_inputs = Column(JSON, nullable=True)    # what the user asked for (draft only)
    draft_text = Column(Text, nullable=True)
    messages = Column(JSON, default=list, nullable=False)  # [{role: user|assistant, text, at}]
    model = Column(String(80), nullable=True)
    # tenancy evidence (review only)
    tenancy_id = Column(String(36), ForeignKey("tenancies.id", ondelete="SET NULL"), nullable=True, index=True)
    shared_with_admin_at = Column(DateTime, nullable=True)
    delete_after = Column(DateTime, nullable=True)  # NULL while an admin still needs it as evidence
    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    tenancy = relationship("Tenancy")
