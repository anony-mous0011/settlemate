"""
Verification workflow rules, shared by the applicant API and the admin API.

Key rules (see docs/VERIFICATION_ADMIN_PLAN.md):
  * Uploading documents never passes a check. Only an admin action does.
  * Intermediate statuses (identity_checked / ownership_reviewed / authority_reviewed)
    are DERIVED from check results, so status can't drift from the evidence.
  * Approval requires: identity  -> identity check passed
                       property (owner)  -> identity + ownership_documents passed
                       property (broker) -> identity + listing_authority passed
  * Physical inspection is optional and never implied.
"""
from datetime import datetime, timezone
from typing import Dict, List, Optional

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.models import User, Property
from app.models.verification import (
    VerificationRequest,
    VerificationCheck,
    REVIEWABLE,
)

CHECK_LABELS = {
    "identity": "Identity Checked",
    "ownership_documents": "Ownership Documents Reviewed",
    "listing_authority": "Listing Authority Reviewed",
    "physical_inspection": "Property Physically Inspected",
}

CHECK_EXPLANATIONS = {
    "identity": "A SettleMate reviewer compared the provider's government ID with their account details.",
    "ownership_documents": "A reviewer read the ownership documents (e.g. sale deed, property tax record) and matched the owner name and address. This is not a legal title search.",
    "listing_authority": "A reviewer checked the owner's written authorisation, power of attorney or management agreement allowing this broker to list the property.",
    "physical_inspection": "A SettleMate representative visited the property in person.",
}


def now():
    return datetime.now(timezone.utc)


def conflict(msg: str):
    raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=msg)


def applicable_checks(req: VerificationRequest) -> List[str]:
    if req.kind == "identity":
        return ["identity"]
    if req.applicant_role == "broker":
        return ["identity", "listing_authority", "ownership_documents", "physical_inspection"]
    return ["identity", "ownership_documents", "physical_inspection"]


def required_checks(req: VerificationRequest) -> List[str]:
    if req.kind == "identity":
        return ["identity"]
    return ["identity", "listing_authority" if req.applicant_role == "broker" else "ownership_documents"]


def ensure_checks(db: Session, req: VerificationRequest) -> Dict[str, VerificationCheck]:
    existing = {c.check_type: c for c in req.checks}
    for ct in applicable_checks(req):
        if ct not in existing:
            chk = VerificationCheck(request_id=req.id, check_type=ct, result="not_started")
            db.add(chk)
            req.checks.append(chk)
            existing[ct] = chk
    # A person already identity-verified by an admin doesn't need a second ID review for each
    # listing: carry over that earlier human decision (only onto a check nobody has reviewed yet).
    ident = existing.get("identity")
    if (
        req.kind == "property"
        and ident is not None
        and ident.result == "not_started"
        and req.user is not None
        and req.user.identity_status == "verified"
    ):
        ident.result = "passed"
        ident.reviewed_by = req.user.identity_checked_by
        ident.reviewed_at = req.user.identity_checked_at or now()
        ident.notes = "Carried over from the provider's approved identity verification."
        if req.status in REVIEWABLE and req.status != "submitted":
            req.status = derive_review_status(req)
            sync_subject(req)
    return existing


def derive_review_status(req: VerificationRequest) -> str:
    """Status while under review, computed from the check results."""
    checks = {c.check_type: c.result for c in req.checks}
    if req.kind == "identity":
        return "pending_review"
    if checks.get("identity") != "passed":
        return "pending_review"
    key = "listing_authority" if req.applicant_role == "broker" else "ownership_documents"
    if checks.get(key) == "passed":
        return "authority_reviewed" if req.applicant_role == "broker" else "ownership_reviewed"
    return "identity_checked"


def sync_subject(req: VerificationRequest) -> None:
    """Mirror the request status onto the property / user it verifies."""
    if req.kind == "property" and req.property is not None:
        req.property.verification_status = req.status
    elif req.kind == "identity" and req.user is not None:
        mapping = {
            "approved": "verified",
            "rejected": "rejected",
            "draft": "unverified",
        }
        if req.user.identity_status != "verified" or req.status == "approved":
            req.user.identity_status = mapping.get(req.status, "submitted")


def assert_can_approve(req: VerificationRequest) -> None:
    if req.status not in REVIEWABLE:
        conflict("Only requests under review can be approved.")
    results = {c.check_type: c.result for c in req.checks}
    missing = [CHECK_LABELS[c] for c in required_checks(req) if results.get(c) != "passed"]
    if missing:
        conflict("Cannot approve yet. These checks must be marked as passed first: " + ", ".join(missing) + ".")


def public_verification(prop: Property, latest: Optional[VerificationRequest], owner: Optional[User]) -> dict:
    """What relocators may see: only checks that actually passed, plus an honest explanation."""
    passed = set()
    if latest is not None and prop.verification_status not in ("suspended",):
        passed = {c.check_type for c in latest.checks if c.result == "passed"}
    if owner is not None and owner.identity_status == "verified":
        passed.add("identity")
    order = ["identity", "ownership_documents", "listing_authority", "physical_inspection"]
    return {
        "status": prop.verification_status if prop.verification_status in ("approved",) else "not_fully_reviewed",
        "labels": [CHECK_LABELS[c] for c in order if c in passed],
        "checks": [
            {
                "type": c,
                "label": CHECK_LABELS[c],
                "completed": c in passed,
                "explanation": CHECK_EXPLANATIONS[c],
            }
            for c in order
        ],
    }
