from __future__ import annotations

import json

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from ..constants import SESSION_STATE_LABELS, status_label
from ..database import get_db
from ..models import InventoryItem, InventoryScan, InventorySession
from ..schemas import (
    ItemUpdateRequest,
    ResolveRequest,
    ScanRequest,
    SessionCloseRequest,
    SessionCreate,
)
from ..services.inventory_service import (
    ServiceError,
    compute_session_metrics,
    create_session_with_snapshot,
    format_location,
    record_scan,
    resolve_code,
    serialize_session_item,
    transition_session_state,
    update_item_decision,
)

router = APIRouter(prefix="/api/v1", tags=["inventory"])


def _handle_service_error(exc: ServiceError):
    raise HTTPException(
        status_code=exc.status_code,
        detail={"code": exc.code, "message": exc.message, "field": exc.field},
    )


def _serialize_session(db: Session, s: InventorySession) -> dict:
    metrics = compute_session_metrics(db, s.id)
    return {
        "id": s.id,
        "name": s.name,
        "scope": json.loads(s.scope_json),
        "state": s.state,
        "state_label": SESSION_STATE_LABELS.get(s.state, s.state),
        "started_at": s.started_at,
        "closed_at": s.closed_at,
        "note": s.note,
        **metrics,
    }


@router.get("/sessions")
def list_sessions(db: Session = Depends(get_db)):
    sessions = (
        db.execute(select(InventorySession).order_by(InventorySession.id.desc()))
        .scalars()
        .all()
    )
    items = [_serialize_session(db, s) for s in sessions]
    return {"items": items, "total": len(items), "page": 1, "page_size": max(len(items), 1)}


@router.post("/sessions", status_code=201)
def create_session(payload: SessionCreate, db: Session = Depends(get_db)):
    try:
        s = create_session_with_snapshot(
            db,
            name=payload.name,
            scope_type=payload.scope_type,
            department=payload.department,
            location_id=payload.location_id,
            note=payload.note,
        )
    except ServiceError as exc:
        _handle_service_error(exc)
    return _serialize_session(db, s)


@router.get("/sessions/{session_id}")
def get_session(session_id: int, db: Session = Depends(get_db)):
    s = db.get(InventorySession, session_id)
    if not s:
        raise HTTPException(
            status_code=404,
            detail={"code": "SESSION_NOT_FOUND", "message": "Sessiya topilmadi", "field": None},
        )
    data = _serialize_session(db, s)

    recent_scans = (
        db.execute(
            select(InventoryScan)
            .options(joinedload(InventoryScan.asset), joinedload(InventoryScan.observed_location))
            .where(InventoryScan.session_id == session_id)
            .order_by(InventoryScan.scanned_at.desc(), InventoryScan.id.desc())
            .limit(15)
        )
        .scalars()
        .all()
    )
    data["recent_scans"] = [
        {
            "id": sc.id,
            "raw_code": sc.raw_code,
            "asset_id": sc.asset_id,
            "inventory_no": sc.asset.inventory_no if sc.asset else None,
            "asset_name": sc.asset.name if sc.asset else "Bazada topilmagan",
            "method": sc.method,
            "result": sc.result,
            "result_label": status_label(sc.result),
            "observed_location_label": format_location(sc.observed_location)
            if sc.observed_location
            else None,
            "scanned_at": sc.scanned_at,
            "note": sc.note,
        }
        for sc in recent_scans
    ]
    return data


@router.post("/sessions/{session_id}/resolve")
def resolve_session_code(
    session_id: int,
    payload: ResolveRequest,
    db: Session = Depends(get_db),
):
    try:
        return resolve_code(db, session_id, payload.raw_code, payload.observed_location_id)
    except ServiceError as exc:
        _handle_service_error(exc)


@router.post("/sessions/{session_id}/scan")
def scan_session_code(
    session_id: int,
    payload: ScanRequest,
    db: Session = Depends(get_db),
):
    try:
        return record_scan(
            db,
            session_id,
            request_id=payload.request_id,
            method=payload.method,
            raw_code=payload.raw_code,
            observed_location_id=payload.observed_location_id,
            condition=payload.condition,
            confirmed=payload.confirmed,
            note=payload.note,
            reverify_reason=payload.reverify_reason,
            mark_under_review=payload.mark_under_review,
        )
    except ServiceError as exc:
        _handle_service_error(exc)


@router.get("/sessions/{session_id}/discrepancies")
def list_discrepancies(
    session_id: int,
    status: str | None = None,
    location_id: int | None = None,
    responsible_id: int | None = None,
    department: str | None = None,
    q: str | None = None,
    include_all: bool = Query(False),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    s = db.get(InventorySession, session_id)
    if not s:
        raise HTTPException(
            status_code=404,
            detail={"code": "SESSION_NOT_FOUND", "message": "Sessiya topilmadi", "field": None},
        )

    stmt = (
        select(InventoryItem)
        .options(
            joinedload(InventoryItem.expected_location),
            joinedload(InventoryItem.observed_location),
            joinedload(InventoryItem.responsible),
            joinedload(InventoryItem.asset),
        )
        .where(InventoryItem.session_id == session_id)
        .order_by(InventoryItem.id.asc())
    )
    if status and status.upper() != "ALL" and status.upper() != "EXTRA":
        stmt = stmt.where(InventoryItem.status == status.upper())
    elif not include_all and not status:
        stmt = stmt.where(
            InventoryItem.status.in_(["UNVERIFIED", "MISPLACED", "UNDER_REVIEW", "MISSING"])
        )

    all_rows = [serialize_session_item(it) for it in db.execute(stmt).scalars().all()]

    if status and status.upper() == "EXTRA":
        all_rows = []
    if location_id:
        all_rows = [r for r in all_rows if r["expected_location_id"] == location_id or r["observed_location_id"] == location_id]
    if responsible_id:
        all_rows = [r for r in all_rows if r["responsible_id"] == responsible_id]
    if department:
        all_rows = [r for r in all_rows if r["expected_department"] == department]
    if q and q.strip():
        ql = q.strip().lower()
        all_rows = [
            r
            for r in all_rows
            if ql in (r.get("inventory_no") or "").lower()
            or ql in (r.get("name") or "").lower()
            or ql in (r.get("responsible_name") or "").lower()
            or ql in (r.get("expected_room") or "").lower()
        ]

    all_rows.sort(key=lambda r: r.get("inventory_no") or "")
    total = len(all_rows)
    start = (page - 1) * page_size
    page_rows = all_rows[start : start + page_size]

    # Distinct EXTRA scans grouped separately
    extras_raw = (
        db.execute(
            select(InventoryScan)
            .options(joinedload(InventoryScan.asset), joinedload(InventoryScan.observed_location))
            .where(InventoryScan.session_id == session_id, InventoryScan.result == "EXTRA")
            .order_by(InventoryScan.scanned_at.desc())
        )
        .scalars()
        .all()
    )
    seen_codes: set[str] = set()
    extras = []
    for ex in extras_raw:
        if ex.raw_code in seen_codes:
            continue
        seen_codes.add(ex.raw_code)
        extras.append(
            {
                "id": ex.id,
                "raw_code": ex.raw_code,
                "asset_id": ex.asset_id,
                "inventory_no": ex.asset.inventory_no if ex.asset else None,
                "name": ex.asset.name if ex.asset else "Bazada topilmagan kod",
                "observed_location_label": format_location(ex.observed_location)
                if ex.observed_location
                else None,
                "method": ex.method,
                "scanned_at": ex.scanned_at,
                "note": ex.note,
                "status": "EXTRA",
                "status_label": status_label("EXTRA"),
            }
        )

    return {
        "items": page_rows,
        "extras": extras,
        "total": total,
        "page": page,
        "page_size": page_size,
        "metrics": compute_session_metrics(db, session_id),
    }


@router.patch("/sessions/{session_id}/items/{item_id}")
def patch_session_item(
    session_id: int,
    item_id: int,
    payload: ItemUpdateRequest,
    db: Session = Depends(get_db),
):
    try:
        return update_item_decision(
            db,
            session_id,
            item_id,
            new_status=payload.status,
            observed_location_id=payload.observed_location_id,
            observed_condition=payload.observed_condition,
            note=payload.note,
            reason=payload.reason,
            confirmed=payload.confirmed,
        )
    except ServiceError as exc:
        _handle_service_error(exc)


@router.post("/sessions/{session_id}/review")
def move_session_to_review(session_id: int, db: Session = Depends(get_db)):
    try:
        return transition_session_state(db, session_id, "REVIEW")
    except ServiceError as exc:
        _handle_service_error(exc)


@router.post("/sessions/{session_id}/close")
def close_session(
    session_id: int,
    payload: SessionCloseRequest | None = None,
    db: Session = Depends(get_db),
):
    body = payload or SessionCloseRequest()
    try:
        return transition_session_state(
            db,
            session_id,
            "CLOSED",
            confirm_unverified=body.confirm_unverified,
            note=body.note,
        )
    except ServiceError as exc:
        _handle_service_error(exc)
