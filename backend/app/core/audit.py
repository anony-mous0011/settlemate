"""Append-only admin audit trail. Rows are added in the same transaction as the change."""
from typing import Any, Optional
from sqlalchemy.orm import Session

from app.models.verification import AdminAuditLog


def record(
    db: Session,
    actor,
    action: str,
    target_type: str,
    target_id: str,
    before: Optional[Any] = None,
    after: Optional[Any] = None,
    reason: Optional[str] = None,
) -> None:
    """Stage an audit row; the caller's db.commit() persists it together with the change."""
    db.add(
        AdminAuditLog(
            actor_id=actor.id,
            actor_email=actor.email,
            action=action,
            target_type=target_type,
            target_id=target_id,
            before_json=before,
            after_json=after,
            reason=reason,
        )
    )
