import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, BigInteger, DateTime, ForeignKey, UniqueConstraint, JSON, Text
from sqlalchemy.orm import relationship
from app.core.database import Base

def generate_uuid():
    return str(uuid.uuid4())

class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    email = Column(String(255), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(50), default="relocator", nullable=False)
    name = Column(String(255), nullable=False)
    phone = Column(String(50), nullable=True)
    # Owner/broker business details captured during onboarding (agency, RERA, corridors, ...)
    provider_profile = Column(JSON, nullable=True)
    # Account moderation (admins can suspend; suspended users can't log in or call the API)
    status = Column(String(20), default="active", nullable=False)  # active, suspended
    suspended_reason = Column(Text, nullable=True)
    suspended_at = Column(DateTime, nullable=True)
    # Individual identity verification, set only by an admin reviewing an identity request
    identity_status = Column(String(30), default="unverified", nullable=False)  # unverified, submitted, verified, rejected
    identity_checked_at = Column(DateTime, nullable=True)
    identity_checked_by = Column(String(36), nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    # Relationships
    move_preference = relationship("MovePreference", back_populates="user", uselist=False, cascade="all, delete-orphan")
    detailed_profile = relationship("DetailedProfile", back_populates="user", uselist=False, cascade="all, delete-orphan")
    sent_connections = relationship("Connection", foreign_keys="Connection.from_user_id", back_populates="from_user", cascade="all, delete-orphan")
    received_connections = relationship("Connection", foreign_keys="Connection.to_user_id", back_populates="to_user", cascade="all, delete-orphan")


class MovePreference(Base):
    __tablename__ = "move_preferences"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    city = Column(String(100), default="Delhi NCR", nullable=False)
    corridor = Column(String(100), nullable=False)
    budget_min = Column(Integer, default=12000, nullable=False)
    budget_max = Column(Integer, default=18000, nullable=False)
    move_in_month = Column(String(50), default="Dec 2026", nullable=False)
    habits = Column(JSON, default=dict, nullable=False)  # JSON e.g. {"food": "Vegetarian", "schedule": "Early riser", ...}

    user = relationship("User", back_populates="move_preference")


class DetailedProfile(Base):
    __tablename__ = "detailed_profiles"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    bio = Column(Text, nullable=True)
    occupation = Column(String(150), nullable=True)
    age = Column(Integer, nullable=True)
    gender = Column(String(50), nullable=True)
    reason = Column(String(255), nullable=True)
    roommate_preferences = Column(JSON, default=dict, nullable=False)
    housing_preferences = Column(JSON, default=dict, nullable=False)
    amenities = Column(JSON, default=dict, nullable=False)

    user = relationship("User", back_populates="detailed_profile")


class Connection(Base):
    __tablename__ = "connections"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    from_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    to_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(String(20), default="pending", nullable=False)  # pending, accepted, declined
    note = Column(Text, nullable=True)
    # Set when the connection is an enquiry about a specific listing
    property_id = Column(String(36), ForeignKey("properties.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    __table_args__ = (
        UniqueConstraint("from_user_id", "to_user_id", name="uq_user_connection_pair"),
    )

    from_user = relationship("User", foreign_keys=[from_user_id], back_populates="sent_connections")
    property = relationship("Property", foreign_keys=[property_id])
    to_user = relationship("User", foreign_keys=[to_user_id], back_populates="received_connections")


class Message(Base):
    __tablename__ = "messages"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    sender_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    receiver_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    sender = relationship("User", foreign_keys=[sender_id])
    receiver = relationship("User", foreign_keys=[receiver_id])


class Property(Base):
    __tablename__ = "properties"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    owner_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    property_type = Column(String(100), default="2BHK Shared Flat", nullable=False)
    price_per_month = Column(Integer, nullable=False)
    deposit = Column(Integer, default=0, nullable=False)
    location = Column(String(200), nullable=False)
    city = Column(String(100), default="Delhi NCR", nullable=False)
    amenities = Column(JSON, default=list, nullable=False)
    available_date = Column(String(50), default="Dec 2026", nullable=False)
    owner_name = Column(String(255), nullable=False)
    owner_type = Column(String(50), default="Direct Owner", nullable=False)
    description = Column(Text, nullable=True)
    image_src = Column(String(255), nullable=True)
    roommates_needed = Column(Integer, default=1, nullable=False)
    status = Column(String(20), default="Active", nullable=False)  # Active, Occupied
    furnishing = Column(String(100), nullable=True)
    preferred_tenant = Column(String(150), nullable=True)
    food_policy = Column(String(150), nullable=True)
    lease_term = Column(String(100), nullable=True)
    photos = Column(JSON, default=list, nullable=True)
    # Verification workflow state (see VerificationRequest) and admin moderation
    verification_status = Column(String(30), default="draft", nullable=False)
    moderation_status = Column(String(20), default="visible", nullable=False)  # visible, suspended
    moderation_reason = Column(Text, nullable=True)
    # Canonical area (free-text `location` is mapped to it); used for locality reviews
    locality_id = Column(String(36), nullable=True, index=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    owner = relationship("User", foreign_keys=[owner_id])

