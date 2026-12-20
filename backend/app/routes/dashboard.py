from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..database import get_db
from ..services.analytics_service import get_dashboard_data

router = APIRouter(prefix="/api/v1", tags=["dashboard"])


@router.get("/dashboard")
def dashboard(session_id: int | None = Query(None), db: Session = Depends(get_db)):
    return get_dashboard_data(db, session_id=session_id)
