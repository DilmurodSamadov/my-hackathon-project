from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..services.analytics_service import get_purchases_data

router = APIRouter(prefix="/api/v1", tags=["purchases"])


@router.get("/purchases")
def purchases(db: Session = Depends(get_db)):
    return get_purchases_data(db)


@router.get("/public-lots")
def open_data(db: Session = Depends(get_db)):
    from ..services.public_lots import public_lots
    return public_lots(db)
