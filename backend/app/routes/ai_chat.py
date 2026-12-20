from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..schemas import AiChatRequest
from ..services.gemini_chat_service import run_gemini_chat

router = APIRouter(prefix="/api/v1", tags=["ai-chat"])


@router.post("/ai/chat")
def ai_chat(payload: AiChatRequest, db: Session = Depends(get_db)):
    history = [{"role": m.role, "content": m.content} for m in payload.history]
    return run_gemini_chat(db, message=payload.message, history=history)
