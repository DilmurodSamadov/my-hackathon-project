from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session

from ..constants import REPORT_TYPES
from ..database import get_db
from ..services.excel_service import build_report_data, export_report_csv, export_report_xlsx
from ..services.inventory_service import get_active_session
from ..services.pdf_service import export_report_pdf

router = APIRouter(prefix="/api/v1", tags=["reports"])


@router.get("/reports/types")
def report_types():
    return {"items": [{"code": k, "label": v} for k, v in REPORT_TYPES.items()]}


@router.get("/reports")
def reports(
    session_id: int | None = Query(None),
    type: str = Query("general"),
    format: str = Query("preview", pattern="^(preview|xlsx|csv|pdf)$"),
    department: str | None = None,
    location_id: int | None = None,
    responsible_id: int | None = None,
    status: str | None = None,
    q: str | None = None,
    db: Session = Depends(get_db),
):
    target_sid = session_id
    if target_sid is None:
        active = get_active_session(db)
        target_sid = active.id if active else None
    if target_sid is None:
        raise HTTPException(
            status_code=404,
            detail={"code": "SESSION_NOT_FOUND", "message": "Hisobot uchun sessiya topilmadi", "field": "session_id"},
        )

    try:
        report = build_report_data(
            db,
            session_id=target_sid,
            report_type=type,
            department=department,
            location_id=location_id,
            responsible_id=responsible_id,
            status_filter=status,
            search=q,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=404,
            detail={"code": "SESSION_NOT_FOUND", "message": str(exc), "field": "session_id"},
        )

    if format == "preview":
        return report

    safe_name = f"assetguard_{report['report_type']}_s{target_sid}"
    if format == "xlsx":
        data = export_report_xlsx(report)
        return Response(
            content=data,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f'attachment; filename="{safe_name}.xlsx"'},
        )
    if format == "csv":
        data = export_report_csv(report)
        return Response(
            content=data,
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{safe_name}.csv"'},
        )
    if format == "pdf":
        data = export_report_pdf(report)
        return Response(
            content=data,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{safe_name}.pdf"'},
        )
    return report
