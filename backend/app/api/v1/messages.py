from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import User, Message
from app.schemas.schemas import MessageCreate, MessageResponse
from app.api.v1.connections import are_connected

router = APIRouter(tags=["messages"])

NOT_CONNECTED = (
    "You can message this person once your connection request has been accepted."
)


def _to_response(m: Message) -> MessageResponse:
    return MessageResponse(
        id=m.id,
        sender_id=m.sender_id,
        sender_name=m.sender.name if m.sender else "User",
        receiver_id=m.receiver_id,
        content=m.content,
        created_at=m.created_at,
    )


@router.get("/messages/{user_id}", response_model=List[MessageResponse])
def get_messages(
    user_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # The single rule for every role pair: chat opens once the connection is accepted.
    if not are_connected(db, current_user.id, user_id):
        raise HTTPException(status.HTTP_403_FORBIDDEN, NOT_CONNECTED)

    messages = db.query(Message).filter(
        or_(
            and_(Message.sender_id == current_user.id, Message.receiver_id == user_id),
            and_(Message.sender_id == user_id, Message.receiver_id == current_user.id),
        )
    ).order_by(Message.created_at.asc()).all()
    return [_to_response(m) for m in messages]


@router.post("/messages", response_model=MessageResponse)
def send_message(
    req: MessageCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    content = req.content.strip()
    if not content:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Message content cannot be empty")
    if len(content) > 4000:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Message is too long (max 4000 characters)")

    if not db.query(User).filter(User.id == req.receiver_id).first():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "That user no longer exists")
    if not are_connected(db, current_user.id, req.receiver_id):
        raise HTTPException(status.HTTP_403_FORBIDDEN, NOT_CONNECTED)

    msg = Message(sender_id=current_user.id, receiver_id=req.receiver_id, content=content)
    db.add(msg)
    db.commit()
    db.refresh(msg)
    return _to_response(msg)
