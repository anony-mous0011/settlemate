from datetime import datetime
from typing import Optional, List, Dict, Any, Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator

UserRole = Literal["relocator", "owner", "broker"]

# --- Auth Schemas ---
class SignupRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)
    name: str = Field(..., min_length=1, max_length=255)
    role: UserRole = "relocator"
    phone: Optional[str] = Field(default=None, max_length=50)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        v = v.strip().lower()
        local, sep, domain = v.partition("@")
        if not sep or not local or "." not in domain:
            raise ValueError("Please enter a valid email address")
        return v

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Name cannot be empty")
        return v

class LoginRequest(BaseModel):
    email: str = Field(..., min_length=1, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)

class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: str
    name: str
    role: str
    phone: Optional[str] = None
    provider_profile: Optional[Dict[str, Any]] = None
    status: str = "active"
    identity_status: str = "unverified"
    created_at: datetime

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


# --- Preferences Schemas ---
class MovePreferenceUpdate(BaseModel):
    city: str = "Delhi NCR"
    corridor: str
    budget_min: int = 12000
    budget_max: int = 18000
    move_in_month: str = "Dec 2026"
    habits: Dict[str, Any] = Field(default_factory=dict)

class MovePreferenceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    city: str
    corridor: str
    budget_min: int
    budget_max: int
    move_in_month: str
    habits: Dict[str, Any]


# --- Detailed Profile Schemas ---
class DetailedProfileUpdate(BaseModel):
    bio: Optional[str] = None
    occupation: Optional[str] = None
    age: Optional[int] = None
    gender: Optional[str] = None
    reason: Optional[str] = None
    roommate_preferences: Dict[str, Any] = Field(default_factory=dict)
    housing_preferences: Dict[str, Any] = Field(default_factory=dict)
    amenities: Dict[str, Any] = Field(default_factory=dict)

class DetailedProfileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    bio: Optional[str] = None
    occupation: Optional[str] = None
    age: Optional[int] = None
    gender: Optional[str] = None
    reason: Optional[str] = None
    roommate_preferences: Dict[str, Any]
    housing_preferences: Dict[str, Any]
    amenities: Dict[str, Any]


# --- Match Schemas ---
class MatchResponse(BaseModel):
    id: str
    name: str
    email: str
    initials: str
    age: Optional[int] = None
    occupation: Optional[str] = None
    location: str
    timeline: str
    budget: str
    habits: List[str] = Field(default_factory=list)
    match_percentage: int
    match_reasons: List[str] = Field(default_factory=list)
    bio: Optional[str] = None
    phone: Optional[str] = None
    connection_status: Optional[str] = None  # None, "pending", "accepted", "declined"
    connection_id: Optional[str] = None
    identity_verified: bool = False


# --- Connection Schemas ---
class ConnectionCreate(BaseModel):
    to_user_id: str
    note: Optional[str] = Field(default=None, max_length=2000)
    property_id: Optional[str] = None  # set when enquiring about a listing

class ConnectionUpdate(BaseModel):
    status: Literal["accepted", "declined"]

class ConnectionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    from_user_id: str
    from_user_name: str
    from_user_email: Optional[str] = None
    from_user_initials: str
    from_user_occupation: Optional[str] = None
    from_user_location: Optional[str] = None
    from_user_phone: Optional[str] = None
    to_user_id: str
    to_user_name: str
    to_user_email: Optional[str] = None
    to_user_initials: str
    to_user_occupation: Optional[str] = None
    to_user_location: Optional[str] = None
    to_user_phone: Optional[str] = None
    from_user_role: Optional[str] = None
    to_user_role: Optional[str] = None
    from_user_identity_verified: bool = False
    to_user_identity_verified: bool = False
    property_id: Optional[str] = None
    property_title: Optional[str] = None
    status: str
    note: Optional[str] = None
    created_at: datetime


# --- Message Schemas ---
class MessageCreate(BaseModel):
    receiver_id: str
    content: str

class MessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    sender_id: str
    sender_name: str
    receiver_id: str
    content: str
    created_at: datetime


# --- Property Schemas ---
class PropertyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    owner_id: str
    title: str
    property_type: str
    price_per_month: int
    deposit: int
    location: str
    city: str
    amenities: List[str]
    available_date: str
    owner_name: str
    owner_type: str
    description: Optional[str] = None
    image_src: Optional[str] = None
    roommates_needed: int
    status: str = "Active"
    furnishing: Optional[str] = None
    preferred_tenant: Optional[str] = None
    food_policy: Optional[str] = None
    lease_term: Optional[str] = None
    photos: List[str] = Field(default_factory=list)
    enquiries_count: int = 0
    verification_status: str = "draft"
    moderation_status: str = "visible"
    moderation_reason: Optional[str] = None
    locality_id: Optional[str] = None
    # Public, accurate verification summary (only checks that actually passed)
    verification: Optional[Dict[str, Any]] = None
    created_at: datetime

    @field_validator("photos", "amenities", mode="before")
    @classmethod
    def none_to_list(cls, v):
        return v or []


class PropertyCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    property_type: str = Field(default="2BHK Shared Flat", max_length=100)
    price_per_month: int = Field(..., gt=0)
    deposit: int = Field(default=0, ge=0)
    location: str = Field(..., min_length=1, max_length=200)
    city: str = Field(default="Delhi NCR", max_length=100)
    amenities: List[str] = Field(default_factory=list)
    available_date: str = Field(default="Dec 2026", max_length=50)
    description: Optional[str] = None
    roommates_needed: int = Field(default=1, ge=1)
    status: Literal["Active", "Occupied"] = "Active"
    furnishing: Optional[str] = None
    preferred_tenant: Optional[str] = None
    food_policy: Optional[str] = None
    lease_term: Optional[str] = None
    photos: List[str] = Field(default_factory=list)


class PropertyUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=255)
    property_type: Optional[str] = None
    price_per_month: Optional[int] = Field(default=None, gt=0)
    deposit: Optional[int] = Field(default=None, ge=0)
    location: Optional[str] = Field(default=None, min_length=1, max_length=200)
    city: Optional[str] = None
    amenities: Optional[List[str]] = None
    available_date: Optional[str] = None
    description: Optional[str] = None
    roommates_needed: Optional[int] = Field(default=None, ge=1)
    status: Optional[Literal["Active", "Occupied"]] = None
    furnishing: Optional[str] = None
    preferred_tenant: Optional[str] = None
    food_policy: Optional[str] = None
    lease_term: Optional[str] = None
    photos: Optional[List[str]] = None


class ProviderProfile(BaseModel):
    """Owner/broker business details from onboarding. Extra keys are kept."""
    model_config = ConfigDict(extra="allow")

    agencyName: Optional[str] = None
    reraNumber: Optional[str] = None
    phone: Optional[str] = None
    corridors: List[str] = Field(default_factory=list)
    inventorySize: Optional[str] = None
    visitHours: Optional[str] = None

