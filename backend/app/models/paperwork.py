"""
Paperwork Copilot (Phase 2, no AI): an admin-curated library of official sources, FAQs and checklists.

Nothing here is generated. Every answer shown to a user is either an admin-approved FAQ that cites an
approved source, or a passage quoted word-for-word from an approved source. If nothing matches, the user
is told we couldn't verify it. The library starts empty on purpose: no legal content is invented.
"""
from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, JSON, String, Text, UniqueConstraint
from sqlalchemy.orm import relationship
from app.core.database import Base
from app.models.models import generate_uuid


def utcnow():
    return datetime.now(timezone.utc)


# ---- vocabulary ----
JURISDICTIONS = {
    "IN": "All India (central)",
    "DL": "Delhi",
    "HR": "Haryana",
    "UP": "Uttar Pradesh",
    "MH": "Maharashtra",
    "KA": "Karnataka",
    "TN": "Tamil Nadu",
    "TS": "Telangana",
    "WB": "West Bengal",
    "RJ": "Rajasthan",
    "GJ": "Gujarat",
}
SOURCE_TYPES = ("act", "rules", "notification", "official_portal", "official_faq", "guidance")
LIBRARY_STATUSES = ("draft", "pending_review", "approved", "rejected", "outdated")
AUDIENCES = ("all", "tenant", "owner", "broker")
TOPICS = (
    "rent_agreement", "registration", "stamp_duty", "security_deposit", "police_verification",
    "rent_increase", "eviction", "maintenance", "notice_period", "brokerage", "move_in", "move_out",
)


class KnowledgeSource(Base):
    """An official document or page an admin has read and pasted in (with its URL)."""
    __tablename__ = "knowledge_sources"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    title = Column(String(200), nullable=False)
    jurisdiction_code = Column(String(4), nullable=False, index=True)
    department = Column(String(160), nullable=True)
    source_type = Column(String(30), nullable=False)
    is_official = Column(Boolean, default=True, nullable=False)  # False = general guidance, labelled as such
    topics = Column(JSON, default=list, nullable=False)
    source_url = Column(String(500), nullable=False)
    effective_date = Column(String(10), nullable=True)  # YYYY-MM-DD, as stated by the source
    content_version = Column(Integer, default=0, nullable=False)
    status = Column(String(20), default="draft", nullable=False, index=True)
    review_notes = Column(Text, nullable=True)
    last_verified_at = Column(DateTime, nullable=True)
    verified_by = Column(String(36), nullable=True)
    created_by = Column(String(36), nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    chunks = relationship("KnowledgeChunk", back_populates="source", cascade="all, delete-orphan",
                          order_by="KnowledgeChunk.chunk_index")


class KnowledgeChunk(Base):
    """A passage of a source's text (searched with SQLite FTS5, quoted verbatim)."""
    __tablename__ = "knowledge_chunks"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    source_id = Column(String(36), ForeignKey("knowledge_sources.id", ondelete="CASCADE"), nullable=False, index=True)
    version = Column(Integer, nullable=False)
    chunk_index = Column(Integer, nullable=False)
    section_ref = Column(String(160), nullable=True)
    content = Column(Text, nullable=False)
    content_hash = Column(String(64), nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    source = relationship("KnowledgeSource", back_populates="chunks")


class KnowledgeFaq(Base):
    """A plain-language answer written by an admin. It must cite an approved source to be shown."""
    __tablename__ = "knowledge_faqs"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    jurisdiction_code = Column(String(4), nullable=False, index=True)
    audience = Column(String(10), default="all", nullable=False)
    topic = Column(String(40), nullable=True)
    question = Column(String(300), nullable=False)
    answer = Column(Text, nullable=False)
    source_id = Column(String(36), ForeignKey("knowledge_sources.id", ondelete="CASCADE"), nullable=False)
    source_quote = Column(Text, nullable=True)  # exact words from the source backing the answer
    section_ref = Column(String(160), nullable=True)
    status = Column(String(20), default="draft", nullable=False, index=True)
    review_notes = Column(Text, nullable=True)
    created_by = Column(String(36), nullable=False)
    approved_by = Column(String(36), nullable=True)
    approved_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    source = relationship("KnowledgeSource")


class ChecklistTemplate(Base):
    """Admin-approved checklist for a role in a state. Items may cite a source or be a practical tip."""
    __tablename__ = "checklist_templates"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    jurisdiction_code = Column(String(4), nullable=False, index=True)
    role = Column(String(10), nullable=False)  # tenant | owner | broker
    title = Column(String(160), nullable=False)
    version = Column(Integer, default=1, nullable=False)
    status = Column(String(20), default="draft", nullable=False, index=True)  # draft | approved | retired
    # [{key, label, detail, source_id|null}]
    items = Column(JSON, default=list, nullable=False)
    created_by = Column(String(36), nullable=False)
    approved_by = Column(String(36), nullable=True)
    approved_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)


class RentalChecklist(Base):
    """A person's copy of a template, or one shared by everyone on a tenancy (tenant, owner, broker)."""
    __tablename__ = "rental_checklists"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    template_id = Column(String(36), ForeignKey("checklist_templates.id", ondelete="CASCADE"), nullable=False)
    owner_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    tenancy_id = Column(String(36), ForeignKey("tenancies.id", ondelete="CASCADE"), nullable=True, index=True)
    # {item_key: {done, done_by, done_at}}
    items_state = Column(JSON, default=dict, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    __table_args__ = (
        UniqueConstraint("template_id", "owner_user_id", "tenancy_id", name="uq_checklist_per_owner_tenancy"),
    )

    template = relationship("ChecklistTemplate")
    tenancy = relationship("Tenancy")
