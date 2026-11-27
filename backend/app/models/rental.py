"""
Rental Experience & Trust: localities, tenancies, reviews and responses.
See docs/RENTAL_TRUST_PLAN.md. Moderation decisions are recorded in admin_audit_logs,
and reports about reviews reuse the existing `reports` table.
"""
from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, JSON, String, Text, UniqueConstraint
from sqlalchemy.orm import relationship
from app.core.database import Base
from app.models.models import generate_uuid


def utcnow():
    return datetime.now(timezone.utc)


# ---- vocabulary ----
TENANCY_STATUSES = ("proposed", "active", "ended", "disputed", "cancelled")
REVIEW_SUBJECTS = ("property", "locality", "owner", "broker")
REVIEW_STATUSES = ("pending", "published", "hidden", "removed", "withdrawn")

CATEGORY_KEYS = {
    "property": (
        "condition", "cleanliness", "water", "electricity", "ventilation_light", "maintenance",
        "internet", "deposit_refund", "owner_responsiveness", "listing_accuracy",
    ),
    "locality": (
        "safety", "transport", "groceries", "healthcare", "noise", "internet", "roads", "water",
        "daily_convenience",
    ),
    "owner": (
        "communication", "maintenance_responsiveness", "transparency", "deposit_settlement",
        "agreement_clarity", "privacy_respect",
    ),
    "broker": (
        "communication", "rent_deposit_transparency", "listing_accuracy", "hidden_charges",
        "professionalism", "process_assistance",
    ),
}


class Locality(Base):
    """Canonical area. Property locations are free text, so listings are mapped to one of these."""
    __tablename__ = "localities"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    slug = Column(String(80), unique=True, nullable=False, index=True)
    name = Column(String(120), nullable=False)
    city = Column(String(80), nullable=False)
    state_code = Column(String(4), nullable=False)  # DL, HR, UP, MH, ...
    keywords = Column(JSON, default=list, nullable=False)  # lowercase fragments used for auto-mapping
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)


class Tenancy(Base):
    """
    A rental arrangement both sides confirmed. It is the ONLY thing that makes someone
    eligible to review a property, its locality, its owner or its broker.
    """
    __tablename__ = "tenancies"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    property_id = Column(String(36), ForeignKey("properties.id", ondelete="SET NULL"), nullable=True, index=True)
    # Kept even if the listing is later edited; never contains a street address
    property_snapshot = Column(JSON, nullable=False)
    locality_id = Column(String(36), ForeignKey("localities.id", ondelete="SET NULL"), nullable=True, index=True)
    provider_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    provider_role = Column(String(20), nullable=False)  # owner | broker
    move_in_month = Column(String(7), nullable=False)  # YYYY-MM (month precision on purpose)
    move_out_month = Column(String(7), nullable=True)
    status = Column(String(20), default="proposed", nullable=False, index=True)
    status_before_dispute = Column(String(20), nullable=True)
    proposed_by = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    provider_confirmed_at = Column(DateTime, nullable=True)
    admin_verified = Column(Boolean, default=False, nullable=False)
    admin_verified_by = Column(String(36), nullable=True)
    admin_verified_at = Column(DateTime, nullable=True)
    dispute_reason = Column(Text, nullable=True)
    disputed_by = Column(String(36), nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    property = relationship("Property", foreign_keys=[property_id])
    locality = relationship("Locality", foreign_keys=[locality_id])
    provider = relationship("User", foreign_keys=[provider_id])
    tenants = relationship("TenancyTenant", back_populates="tenancy", cascade="all, delete-orphan")


class TenancyTenant(Base):
    """Co-tenants (SettleMate is built around flatmate groups)."""
    __tablename__ = "tenancy_tenants"

    tenancy_id = Column(String(36), ForeignKey("tenancies.id", ondelete="CASCADE"), primary_key=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True)
    confirmed_at = Column(DateTime, nullable=True)

    tenancy = relationship("Tenancy", back_populates="tenants")
    user = relationship("User", foreign_keys=[user_id])


class Review(Base):
    """One shared table for property, locality, owner and broker reviews."""
    __tablename__ = "reviews"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    tenancy_id = Column(String(36), ForeignKey("tenancies.id", ondelete="CASCADE"), nullable=False, index=True)
    author_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    subject_type = Column(String(20), nullable=False)
    subject_id = Column(String(36), nullable=False)
    overall_rating = Column(Integer, nullable=False)
    category_ratings = Column(JSON, default=dict, nullable=False)
    body = Column(Text, nullable=False)
    move_in_note = Column(Text, nullable=True)
    move_out_note = Column(Text, nullable=True)
    display_name_mode = Column(String(20), default="anonymous", nullable=False)  # anonymous | first_name
    status = Column(String(20), default="published", nullable=False, index=True)
    hold_reason = Column(String(120), nullable=True)  # why it's waiting for moderation
    verified_tenancy = Column(Boolean, default=False, nullable=False)  # computed, never user-set
    edit_deadline = Column(DateTime, nullable=False)
    edited_at = Column(DateTime, nullable=True)
    published_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    __table_args__ = (
        UniqueConstraint("tenancy_id", "author_id", "subject_type", name="uq_review_per_tenancy_subject"),
    )

    tenancy = relationship("Tenancy", foreign_keys=[tenancy_id])
    author = relationship("User", foreign_keys=[author_id])
    response = relationship("ReviewResponse", back_populates="review", uselist=False, cascade="all, delete-orphan")
    photos = relationship("ReviewPhoto", back_populates="review", cascade="all, delete-orphan",
                          order_by="ReviewPhoto.created_at")


class ReviewResponse(Base):
    """The reviewed owner/broker's single public reply. They can reply, never delete the review."""
    __tablename__ = "review_responses"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    review_id = Column(String(36), ForeignKey("reviews.id", ondelete="CASCADE"), nullable=False, unique=True)
    responder_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    body = Column(Text, nullable=False)
    status = Column(String(20), default="published", nullable=False)  # published | hidden
    created_at = Column(DateTime, default=utcnow, nullable=False)
    edited_at = Column(DateTime, nullable=True)

    review = relationship("Review", back_populates="response")
    responder = relationship("User", foreign_keys=[responder_id])


class ReviewPhoto(Base):
    """Optional review photo. Stored privately, EXIF-stripped; public only once approved by a moderator."""
    __tablename__ = "review_photos"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    review_id = Column(String(36), ForeignKey("reviews.id", ondelete="CASCADE"), nullable=False, index=True)
    stored_name = Column(String(80), nullable=False)
    mime_type = Column(String(50), nullable=False)
    size_bytes = Column(Integer, nullable=False)
    sha256 = Column(String(64), nullable=False)
    status = Column(String(20), default="pending", nullable=False)  # pending | approved | rejected
    created_at = Column(DateTime, default=utcnow, nullable=False)

    review = relationship("Review", back_populates="photos")
