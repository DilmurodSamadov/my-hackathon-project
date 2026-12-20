from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..database import get_db
from ..schemas import AnalysisRequest
from ..services.ai_service import generate_analysis
from ..services.analytics_service import get_analytics_data

router = APIRouter(prefix="/api/v1", tags=["analytics"])


@router.get("/analytics")
def analytics(session_id: int | None = Query(None), db: Session = Depends(get_db)):
    return get_analytics_data(db, session_id=session_id)


@router.post("/analysis")
def analysis(payload: AnalysisRequest, db: Session = Depends(get_db)):
    return generate_analysis(db, mode=payload.mode, session_id=payload.session_id)
