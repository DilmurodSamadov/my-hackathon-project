from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session, joinedload

from ..constants import (
    ALLOWED_STATUS_TRANSITIONS,
    DEMO_ORG_NAME,
    condition_label,
    normalize_condition,
    status_label,
)
from ..models import (
    Asset,
    AssetHistory,
    Employee,
    InventoryItem,
    InventoryScan,
    InventorySession,
    Location,
)
from .qr_service import parse_raw_code


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


class ServiceError(Exception):
    def __init__(self, status_code: int, code: str, message: str, field: str | None = None):
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.field = field


def format_location(loc: Location | None) -> str:
    if not loc:
        return "Ma’lumot yo‘q"
    return f"{loc.building}, {loc.room} ({loc.department})"


def asset_to_snapshot(asset: Asset) -> dict[str, Any]:
    return {
        "asset_id": asset.id,
        "inventory_no": asset.inventory_no,
        "name": asset.name,
        "type": asset.type,
        "category_id": asset.category_id,
        "category_name": asset.category.name if asset.category else None,
        "manufacturer": asset.manufacturer,
        "model": asset.model,
        "serial_no": asset.serial_no,
        "condition": asset.condition,
        "condition_label": condition_label(asset.condition),
        "cost_uzs": asset.cost_uzs,
        "residual_uzs": asset.residual_uzs,
        "funding": asset.funding,
        "location_id": asset.location_id,
        "location_label": format_location(asset.location),
        "building": asset.location.building if asset.location else None,
        "department": asset.location.department if asset.location else None,
        "room": asset.location.room if asset.location else None,
        "responsible_id": asset.responsible_id,
        "responsible_name": asset.responsible.full_name if asset.responsible else None,
        "responsible_position": asset.responsible.position if asset.responsible else None,
        "assigned_on": asset.assigned_on,
    }


def compute_session_metrics(db: Session, session_id: int) -> dict[str, Any]:
    sql = text(
        """
        SELECT COUNT(*) AS expected,
               COUNT(CASE WHEN status IN ('VERIFIED','MISPLACED') THEN 1 END) AS seen,
               COUNT(CASE WHEN status='VERIFIED' THEN 1 END) AS verified,
               COUNT(CASE WHEN status='MISPLACED' THEN 1 END) AS misplaced,
               COUNT(CASE WHEN status='UNVERIFIED' THEN 1 END) AS unverified,
               COUNT(CASE WHEN status='UNDER_REVIEW' THEN 1 END) AS under_review,
               COUNT(CASE WHEN status='MISSING' THEN 1 END) AS missing,
               COALESCE(SUM(CASE WHEN status='MISSING' THEN residual_uzs END), 0) AS known_missing_uzs,
               COUNT(CASE WHEN status='MISSING' AND residual_uzs IS NULL THEN 1 END) AS missing_unknown,
               COALESCE(SUM(residual_uzs), 0) AS total_residual_uzs,
               COUNT(CASE WHEN residual_uzs IS NULL THEN 1 END) AS unknown_residual_count
        FROM inventory_items
        WHERE session_id = :session_id
        """
    )
    row = db.execute(sql, {"session_id": session_id}).mappings().first()
    expected = int(row["expected"] or 0) if row else 0
    seen = int(row["seen"] or 0) if row else 0
    extra_count = (
        db.execute(
            select(func.count(func.distinct(InventoryScan.raw_code))).where(
                InventoryScan.session_id == session_id,
                InventoryScan.result == "EXTRA",
            )
        ).scalar()
        or 0
    )
    progress_pct = round(100.0 * seen / expected, 1) if expected > 0 else None
    if progress_pct is not None and progress_pct.is_integer():
        progress_pct = int(progress_pct)
    return {
        "expected": expected,
        "seen": seen,
        "verified": int(row["verified"] or 0) if row else 0,
        "misplaced": int(row["misplaced"] or 0) if row else 0,
        "unverified": int(row["unverified"] or 0) if row else 0,
        "under_review": int(row["under_review"] or 0) if row else 0,
        "missing": int(row["missing"] or 0) if row else 0,
        "extra": int(extra_count),
        "known_missing_uzs": int(row["known_missing_uzs"] or 0) if row else 0,
        "missing_unknown": int(row["missing_unknown"] or 0) if row else 0,
        "total_residual_uzs": int(row["total_residual_uzs"] or 0) if row else 0,
        "unknown_residual_count": int(row["unknown_residual_count"] or 0) if row else 0,
        "progress_pct": progress_pct,
    }


def get_active_session(db: Session) -> InventorySession | None:
    return (
        db.execute(
            select(InventorySession)
            .where(InventorySession.state.in_(["OPEN", "REVIEW"]))
            .order_by(InventorySession.id.desc())
            .limit(1)
        )
        .scalars()
        .first()
    )


def create_session_with_snapshot(
    db: Session,
    *,
    name: str,
    scope_type: str,
    department: str | None = None,
    location_id: int | None = None,
    note: str | None = None,
    started_at: str | None = None,
) -> InventorySession:
    active = get_active_session(db)
    if active:
        raise ServiceError(
            409,
            "ACTIVE_SESSION_EXISTS",
            f"Bir vaqtda faqat bitta faol sessiya bo‘lishi mumkin: «{active.name}». Avval uni yoping.",
            "session",
        )

    scope: dict[str, Any] = {"type": scope_type}
    stmt = (
        select(Asset)
        .options(
            joinedload(Asset.category),
            joinedload(Asset.location),
            joinedload(Asset.responsible),
        )
        .order_by(Asset.inventory_no.asc())
    )
    if scope_type == "department":
        if not department:
            raise ServiceError(422, "DEPARTMENT_REQUIRED", "Bo‘limni tanlang", "department")
        loc_ids = db.execute(select(Location.id).where(Location.department == department)).scalars().all()
        stmt = stmt.where(Asset.location_id.in_(loc_ids)) if loc_ids else stmt.where(Asset.id == "__none__")
        scope["department"] = department
    elif scope_type == "location":
        if not location_id:
            raise ServiceError(422, "LOCATION_REQUIRED", "Xonani tanlang", "location_id")
        loc = db.get(Location, location_id)
        if not loc:
            raise ServiceError(404, "LOCATION_NOT_FOUND", "Tanlangan xona topilmadi", "location_id")
        stmt = stmt.where(Asset.location_id == location_id)
        scope["location_id"] = location_id
        scope["location_label"] = format_location(loc)

    assets = db.execute(stmt).scalars().all()
    if not assets:
        raise ServiceError(
            422,
            "EMPTY_SCOPE",
            "Tanlangan qamrovda birorta ham jihoz topilmadi",
            "scope_type",
        )

    now = started_at or utc_now_iso()
    session_obj = InventorySession(
        name=name.strip(),
        scope_json=json.dumps(scope, ensure_ascii=False),
        state="OPEN",
        started_at=now,
        closed_at=None,
        note=note.strip() if note else None,
    )
    db.add(session_obj)
    db.flush()

    for asset in assets:
        snap = asset_to_snapshot(asset)
        item = InventoryItem(
            session_id=session_obj.id,
            asset_id=asset.id,
            snapshot_json=json.dumps(snap, ensure_ascii=False),
            expected_location_id=asset.location_id,
            observed_location_id=None,
            responsible_id=asset.responsible_id,
            residual_uzs=asset.residual_uzs,
            status="UNVERIFIED",
            observed_condition=None,
            checked_at=None,
            note=None,
        )
        db.add(item)

    db.commit()
    db.refresh(session_obj)
    return session_obj


def _find_asset_by_parsed(db: Session, parsed) -> Asset | None:
    stmt = select(Asset).options(
        joinedload(Asset.category),
        joinedload(Asset.location),
        joinedload(Asset.responsible),
    )
    if parsed.kind == "qr_valid":
        return db.execute(stmt.where(Asset.id == parsed.asset_uuid)).scalars().first()
    if parsed.kind == "inventory_no":
        return (
            db.execute(stmt.where(func.upper(Asset.inventory_no) == parsed.normalized))
            .scalars()
            .first()
        )
    return None


def resolve_code(
    db: Session,
    session_id: int,
    raw_code: str,
    observed_location_id: int | None = None,
) -> dict[str, Any]:
    """Kodni topish — bazaga yozuv qilmaydi va sanoqni o‘zgartirmaydi."""
    session_obj = db.get(InventorySession, session_id)
    if not session_obj:
        raise ServiceError(404, "SESSION_NOT_FOUND", "Inventarizatsiya sessiyasi topilmadi")

    parsed = parse_raw_code(raw_code)
    if parsed.kind == "empty":
        raise ServiceError(422, "EMPTY_CODE", "QR kod yoki inventar raqamini kiriting", "raw_code")
    if parsed.kind == "qr_invalid_format":
        return {
            "found": False,
            "match_type": "INVALID_FORMAT",
            "message": "QR formati noto‘g‘ri. Kutilgan format: AG:<UUID>.",
            "raw_code": raw_code.strip(),
            "normalized_code": parsed.normalized,
            "in_scope": False,
            "duplicate": False,
        }

    asset = _find_asset_by_parsed(db, parsed)
    if not asset:
        if parsed.kind == "qr_valid":
            msg = "Bu UUID bo‘yicha bazada jihoz topilmadi. Yangi aktiv avtomatik yaratilmaydi."
        else:
            msg = "Ushbu inventar raqami reyestrda topilmadi. Yangi aktiv avtomatik yaratilmaydi."
        return {
            "found": False,
            "match_type": "UNKNOWN_CODE",
            "message": msg,
            "raw_code": raw_code.strip(),
            "normalized_code": parsed.normalized,
            "in_scope": False,
            "duplicate": False,
        }

    item = (
        db.execute(
            select(InventoryItem)
            .options(
                joinedload(InventoryItem.expected_location),
                joinedload(InventoryItem.observed_location),
                joinedload(InventoryItem.responsible),
            )
            .where(
                InventoryItem.session_id == session_id,
                InventoryItem.asset_id == asset.id,
            )
        )
        .scalars()
        .first()
    )

    observed_loc = db.get(Location, observed_location_id) if observed_location_id else None
    if not item:
        return {
            "found": True,
            "match_type": "OUT_OF_SCOPE",
            "message": (
                "Jihoz reyestrda bor, lekin joriy sessiya qamroviga kirmaydi "
                "(yangi qo‘shilgan yoki boshqa xona/bo‘lim). Alohida EXTRA qayd etilishi mumkin."
            ),
            "raw_code": raw_code.strip(),
            "normalized_code": parsed.normalized,
            "in_scope": False,
            "duplicate": False,
            "asset": asset_to_snapshot(asset),
            "observed_location_id": observed_location_id,
            "observed_location_label": format_location(observed_loc) if observed_loc else None,
        }

    snapshot = json.loads(item.snapshot_json)
    already_checked = item.status in ("VERIFIED", "MISPLACED", "UNDER_REVIEW", "MISSING")
    location_matches = (
        observed_location_id is None or observed_location_id == item.expected_location_id
    )
    suggested_status = "VERIFIED" if location_matches else "MISPLACED"

    return {
        "found": True,
        "match_type": "IN_SCOPE",
        "message": (
            f"Jihoz avval {status_label(item.status).lower()} sifatida qayd etilgan."
            if already_checked
            else (
                "Kutilgan xona bilan mos. Tasdiqlashdan oldin seriya raqami va texnik holatni tekshiring."
                if location_matches
                else "Kutilgan xonadan farq qiladi! Tasdiqlansa «Boshqa xonada ko‘rilgan» (MISPLACED) bo‘ladi."
            )
        ),
        "raw_code": raw_code.strip(),
        "normalized_code": parsed.normalized,
        "in_scope": True,
        "duplicate": already_checked,
        "suggested_status": suggested_status,
        "location_matches": location_matches,
        "item": {
            "id": item.id,
            "status": item.status,
            "status_label": status_label(item.status),
            "expected_location_id": item.expected_location_id,
            "expected_location_label": format_location(item.expected_location),
            "observed_location_id": item.observed_location_id,
            "observed_location_label": format_location(item.observed_location) if item.observed_location else None,
            "observed_condition": item.observed_condition,
            "observed_condition_label": condition_label(item.observed_condition) if item.observed_condition else None,
            "checked_at": item.checked_at,
            "note": item.note,
            "snapshot": snapshot,
        },
        "asset": asset_to_snapshot(asset),
        "observed_location_id": observed_location_id,
        "observed_location_label": format_location(observed_loc) if observed_loc else None,
    }


def record_scan(
    db: Session,
    session_id: int,
    *,
    request_id: str,
    method: str,
    raw_code: str,
    observed_location_id: int | None,
    condition: str | None,
    confirmed: bool,
    note: str | None = None,
    reverify_reason: str | None = None,
    mark_under_review: bool = False,
) -> dict[str, Any]:
    session_obj = db.get(InventorySession, session_id)
    if not session_obj:
        raise ServiceError(404, "SESSION_NOT_FOUND", "Inventarizatsiya sessiyasi topilmadi")
    if session_obj.state == "CLOSED":
        raise ServiceError(
            409,
            "SESSION_CLOSED",
            "Yopilgan sessiyaga yangi tekshiruv yozib bo‘lmaydi.",
        )
    if not confirmed:
        raise ServiceError(
            422,
            "CONFIRMATION_REQUIRED",
            "Kartani ko‘rish sanoqni o‘zgartirmaydi. Qayd etish uchun tasdiqlash talab etiladi.",
            "confirmed",
        )

    # Idempotency check by request_id
    existing_scan = (
        db.execute(select(InventoryScan).where(InventoryScan.request_id == request_id))
        .scalars()
        .first()
    )
    if existing_scan:
        metrics = compute_session_metrics(db, session_id)
        return {
            "status": existing_scan.result,
            "status_label": status_label(existing_scan.result),
            "duplicate": True,
            "idempotent_replay": True,
            "raw_code": existing_scan.raw_code,
            **metrics,
        }

    if observed_location_id is not None and not db.get(Location, observed_location_id):
        raise ServiceError(404, "LOCATION_NOT_FOUND", "Kuzatilgan xona topilmadi", "observed_location_id")

    norm_cond = None
    if condition:
        norm_cond = normalize_condition(condition)
        if not norm_cond:
            raise ServiceError(422, "INVALID_CONDITION", "Noto‘g‘ri texnik holat qiymati", "condition")

    parsed = parse_raw_code(raw_code)
    if parsed.kind == "empty":
        raise ServiceError(422, "EMPTY_CODE", "Kod bo‘sh bo‘lishi mumkin emas", "raw_code")
    if parsed.kind == "qr_invalid_format":
        raise ServiceError(
            422,
            "INVALID_QR_FORMAT",
            "QR formati noto‘g‘ri. Kutilgan format: AG:<UUID>.",
            "raw_code",
        )

    now = utc_now_iso()
    asset = _find_asset_by_parsed(db, parsed)

    if not asset:
        # Unknown code -> EXTRA scan, never creates an asset!
        existing_extra = (
            db.execute(
                select(InventoryScan).where(
                    InventoryScan.session_id == session_id,
                    InventoryScan.raw_code == parsed.normalized,
                    InventoryScan.result == "EXTRA",
                )
            )
            .scalars()
            .first()
        )
        scan = InventoryScan(
            request_id=request_id,
            session_id=session_id,
            asset_id=None,
            raw_code=parsed.normalized,
            method=method,
            observed_location_id=observed_location_id,
            result="EXTRA",
            scanned_at=now,
            note=note or "Bazada topilmagan kod (EXTRA)",
        )
        db.add(scan)
        db.commit()
        metrics = compute_session_metrics(db, session_id)
        return {
            "status": "EXTRA",
            "status_label": status_label("EXTRA"),
            "duplicate": existing_extra is not None,
            "message": "Noma’lum kod qamrovdan tashqari (EXTRA) sifatida alohida qayd etildi. Yangi aktiv yaratilmadi.",
            "raw_code": parsed.normalized,
            **metrics,
        }

    item = (
        db.execute(
            select(InventoryItem)
            .options(joinedload(InventoryItem.expected_location))
            .where(
                InventoryItem.session_id == session_id,
                InventoryItem.asset_id == asset.id,
            )
        )
        .scalars()
        .first()
    )

    if not item:
        # Exists in registry, outside this session snapshot -> EXTRA
        existing_extra = (
            db.execute(
                select(InventoryScan).where(
                    InventoryScan.session_id == session_id,
                    InventoryScan.raw_code == parsed.normalized,
                    InventoryScan.result == "EXTRA",
                )
            )
            .scalars()
            .first()
        )
        scan = InventoryScan(
            request_id=request_id,
            session_id=session_id,
            asset_id=asset.id,
            raw_code=parsed.normalized,
            method=method,
            observed_location_id=observed_location_id,
            result="EXTRA",
            scanned_at=now,
            note=note or f"Qamrovdan tashqari jihoz: {asset.inventory_no}",
        )
        db.add(scan)
        db.add(
            AssetHistory(
                asset_id=asset.id,
                session_id=session_id,
                action="SCAN_EXTRA",
                before_json=None,
                after_json=json.dumps(
                    {
                        "session_id": session_id,
                        "raw_code": parsed.normalized,
                        "observed_location_id": observed_location_id,
                    },
                    ensure_ascii=False,
                ),
                reason=note or "Qamrovdan tashqari (EXTRA) sifatida ko‘rildi",
                created_at=now,
            )
        )
        db.commit()
        metrics = compute_session_metrics(db, session_id)
        return {
            "status": "EXTRA",
            "status_label": status_label("EXTRA"),
            "duplicate": existing_extra is not None,
            "message": f"{asset.inventory_no} joriy sessiya qamroviga kirmaydi. EXTRA sifatida alohida qayd etildi.",
            "asset_id": asset.id,
            "inventory_no": asset.inventory_no,
            **metrics,
        }

    # Item IS in scope
    prev_status = item.status
    prev_loc = item.observed_location_id
    prev_cond = item.observed_condition
    effective_loc_id = observed_location_id if observed_location_id is not None else item.expected_location_id

    if mark_under_review:
        new_status = "UNDER_REVIEW"
    elif effective_loc_id == item.expected_location_id:
        new_status = "VERIFIED"
    else:
        new_status = "MISPLACED"

    already_verified_same = (
        prev_status == new_status
        and prev_status in ("VERIFIED", "MISPLACED")
        and not reverify_reason
    )
    if already_verified_same:
        scan = InventoryScan(
            request_id=request_id,
            session_id=session_id,
            asset_id=asset.id,
            raw_code=parsed.normalized,
            method=method,
            observed_location_id=effective_loc_id,
            result=prev_status,
            scanned_at=now,
            note=note or "Takroriy skan",
        )
        db.add(scan)
        db.commit()
        metrics = compute_session_metrics(db, session_id)
        return {
            "status": prev_status,
            "status_label": status_label(prev_status),
            "duplicate": True,
            "message": f"{asset.inventory_no} avval {status_label(prev_status).lower()} sifatida tasdiqlangan.",
            "asset_id": asset.id,
            "inventory_no": asset.inventory_no,
            "item_id": item.id,
            **metrics,
        }

    # Check explicit re-verification from MISSING
    if prev_status == "MISSING" and not reverify_reason:
        raise ServiceError(
            409,
            "REASON_REQUIRED",
            "Tasdiqlangan kamomaddagi jihozni qayta ko‘rish uchun sabab kiritish majburiy.",
            "reverify_reason",
        )
    if prev_status == "MISSING":
        new_status = "UNDER_REVIEW"

    # Update item inside single transaction
    item.status = new_status
    item.observed_location_id = effective_loc_id
    if norm_cond:
        item.observed_condition = norm_cond
    item.checked_at = now
    if note is not None and note.strip():
        item.note = note.strip()

    scan = InventoryScan(
        request_id=request_id,
        session_id=session_id,
        asset_id=asset.id,
        raw_code=parsed.normalized,
        method=method,
        observed_location_id=effective_loc_id,
        result=new_status,
        scanned_at=now,
        note=(reverify_reason or note or "").strip() or None,
    )
    db.add(scan)

    action = "REVERIFY" if prev_status != "UNVERIFIED" else f"SCAN_{new_status}"
    db.add(
        AssetHistory(
            asset_id=asset.id,
            session_id=session_id,
            action=action,
            before_json=json.dumps(
                {
                    "status": prev_status,
                    "observed_location_id": prev_loc,
                    "observed_condition": prev_cond,
                },
                ensure_ascii=False,
            ),
            after_json=json.dumps(
                {
                    "status": new_status,
                    "observed_location_id": effective_loc_id,
                    "observed_condition": item.observed_condition,
                },
                ensure_ascii=False,
            ),
            reason=(reverify_reason or note or f"{method} orqali tekshirildi").strip(),
            created_at=now,
        )
    )

    db.commit()
    metrics = compute_session_metrics(db, session_id)
    return {
        "status": new_status,
        "status_label": status_label(new_status),
        "duplicate": prev_status != "UNVERIFIED",
        "message": (
            f"{asset.inventory_no} — {status_label(new_status)}."
            if new_status != "MISPLACED"
            else f"{asset.inventory_no} boshqa xonada ko‘rildi (MISPLACED). Reyestrdagi xona o‘zgartirilmadi."
        ),
        "asset_id": asset.id,
        "inventory_no": asset.inventory_no,
        "item_id": item.id,
        **metrics,
    }


def update_item_decision(
    db: Session,
    session_id: int,
    item_id: int,
    *,
    new_status: str | None,
    observed_location_id: int | None,
    observed_condition: str | None,
    note: str | None,
    reason: str | None,
    confirmed: bool,
) -> dict[str, Any]:
    session_obj = db.get(InventorySession, session_id)
    if not session_obj:
        raise ServiceError(404, "SESSION_NOT_FOUND", "Sessiya topilmadi")
    if session_obj.state == "CLOSED":
        raise ServiceError(409, "SESSION_CLOSED", "Yopilgan sessiya faqat o‘qish rejimida.")

    item = (
        db.execute(
            select(InventoryItem)
            .options(
                joinedload(InventoryItem.expected_location),
                joinedload(InventoryItem.observed_location),
                joinedload(InventoryItem.responsible),
                joinedload(InventoryItem.asset),
            )
            .where(InventoryItem.id == item_id, InventoryItem.session_id == session_id)
        )
        .scalars()
        .first()
    )
    if not item:
        raise ServiceError(404, "ITEM_NOT_FOUND", "Sessiya satri topilmadi")

    prev_status = item.status
    prev_state = {
        "status": item.status,
        "observed_location_id": item.observed_location_id,
        "observed_condition": item.observed_condition,
        "note": item.note,
    }

    target_status = (new_status or item.status).upper()
    if target_status not in ("UNVERIFIED", "VERIFIED", "MISPLACED", "UNDER_REVIEW", "MISSING"):
        raise ServiceError(422, "INVALID_STATUS", "Noto‘g‘ri holat kodi", "status")

    if target_status != prev_status:
        allowed = ALLOWED_STATUS_TRANSITIONS.get(prev_status, set())
        if target_status not in allowed:
            # Allow explicit direct shortcut from UNVERIFIED -> MISSING? Spec says:
            # UNVERIFIED -> UNDER_REVIEW -> MISSING. Enforce strict transition!
            raise ServiceError(
                409,
                "INVALID_TRANSITION",
                f"«{status_label(prev_status)}» holatidan «{status_label(target_status)}» holatiga to‘g‘ridan-to‘g‘ri o‘tib bo‘lmaydi.",
                "status",
            )

    clean_reason = (reason or note or "").strip()
    if target_status == "MISSING":
        if not confirmed:
            raise ServiceError(
                422,
                "CONFIRMATION_REQUIRED",
                "Kamomadni tasdiqlash uchun aniq tasdiq belgisi kerak.",
                "confirmed",
            )
        if not clean_reason:
            raise ServiceError(
                422,
                "REASON_REQUIRED",
                "Kamomadni tasdiqlash uchun izoh (sabab) kiritish majburiy.",
                "reason",
            )
    if prev_status == "MISSING" and target_status == "UNDER_REVIEW" and not clean_reason:
        raise ServiceError(
            422,
            "REASON_REQUIRED",
            "Kamomaddagi jihozni qayta ko‘rish uchun izoh kiritish majburiy.",
            "reason",
        )

    if observed_location_id is not None:
        if not db.get(Location, observed_location_id):
            raise ServiceError(404, "LOCATION_NOT_FOUND", "Xona topilmadi", "observed_location_id")
        item.observed_location_id = observed_location_id
    elif target_status == "VERIFIED" and item.observed_location_id is None:
        item.observed_location_id = item.expected_location_id

    if observed_condition is not None:
        norm_cond = normalize_condition(observed_condition)
        if not norm_cond:
            raise ServiceError(422, "INVALID_CONDITION", "Noto‘g‘ri texnik holat", "observed_condition")
        item.observed_condition = norm_cond

    item.status = target_status
    if note is not None:
        item.note = note.strip() or None
    elif clean_reason:
        item.note = clean_reason
    now = utc_now_iso()
    item.checked_at = now

    db.add(
        AssetHistory(
            asset_id=item.asset_id,
            session_id=session_id,
            action=f"STATUS_{target_status}",
            before_json=json.dumps(prev_state, ensure_ascii=False),
            after_json=json.dumps(
                {
                    "status": item.status,
                    "observed_location_id": item.observed_location_id,
                    "observed_condition": item.observed_condition,
                    "note": item.note,
                },
                ensure_ascii=False,
            ),
            reason=clean_reason or f"Holat yangilandi: {status_label(target_status)}",
            created_at=now,
        )
    )
    db.commit()
    return {
        "item_id": item.id,
        "status": item.status,
        "status_label": status_label(item.status),
        "metrics": compute_session_metrics(db, session_id),
    }


def transition_session_state(
    db: Session,
    session_id: int,
    target_state: str,
    *,
    confirm_unverified: bool = False,
    note: str | None = None,
) -> dict[str, Any]:
    session_obj = db.get(InventorySession, session_id)
    if not session_obj:
        raise ServiceError(404, "SESSION_NOT_FOUND", "Sessiya topilmadi")

    if target_state == "REVIEW":
        if session_obj.state != "OPEN":
            raise ServiceError(
                409,
                "INVALID_SESSION_STATE",
                "Faqat ochiq (OPEN) sessiyani ko‘rib chiqish (REVIEW) bosqichiga o‘tkazish mumkin.",
            )
        session_obj.state = "REVIEW"
        if note:
            session_obj.note = note.strip()
        db.commit()
    elif target_state == "CLOSED":
        if session_obj.state not in ("OPEN", "REVIEW"):
            raise ServiceError(409, "SESSION_CLOSED", "Sessiya allaqachon yopilgan.")
        metrics = compute_session_metrics(db, session_id)
        if metrics["unverified"] > 0 and not confirm_unverified:
            raise ServiceError(
                409,
                "UNVERIFIED_ITEMS_REMAIN",
                f"Sessiyada {metrics['unverified']} ta tekshirilmagan jihoz bor. Ular kamomadga aylantirilmaydi. Yopishni tasdiqlang.",
                "confirm_unverified",
            )
        session_obj.state = "CLOSED"
        session_obj.closed_at = utc_now_iso()
        if note:
            session_obj.note = note.strip()
        db.commit()
    else:
        raise ServiceError(422, "INVALID_SESSION_STATE", "Noto‘g‘ri sessiya bosqichi.")

    return {
        "id": session_obj.id,
        "name": session_obj.name,
        "state": session_obj.state,
        "closed_at": session_obj.closed_at,
        "metrics": compute_session_metrics(db, session_id),
    }


def serialize_session_item(item: InventoryItem) -> dict[str, Any]:
    snap = json.loads(item.snapshot_json)
    return {
        "id": item.id,
        "session_id": item.session_id,
        "asset_id": item.asset_id,
        "inventory_no": snap.get("inventory_no"),
        "name": snap.get("name"),
        "type": snap.get("type"),
        "category_name": snap.get("category_name"),
        "serial_no": snap.get("serial_no"),
        "expected_location_id": item.expected_location_id,
        "expected_location_label": format_location(item.expected_location),
        "expected_department": item.expected_location.department if item.expected_location else snap.get("department"),
        "expected_room": item.expected_location.room if item.expected_location else snap.get("room"),
        "observed_location_id": item.observed_location_id,
        "observed_location_label": format_location(item.observed_location) if item.observed_location else None,
        "observed_room": item.observed_location.room if item.observed_location else None,
        "responsible_id": item.responsible_id,
        "responsible_name": item.responsible.full_name if item.responsible else snap.get("responsible_name"),
        "responsible_position": item.responsible.position if item.responsible else snap.get("responsible_position"),
        "residual_uzs": item.residual_uzs,
        "status": item.status,
        "status_label": status_label(item.status),
        "observed_condition": item.observed_condition,
        "observed_condition_label": condition_label(item.observed_condition) if item.observed_condition else None,
        "snapshot_condition": snap.get("condition"),
        "snapshot_condition_label": snap.get("condition_label"),
        "checked_at": item.checked_at,
        "note": item.note,
        "snapshot": snap,
    }


def is_demo_database(db: Session) -> bool:
    uv = db.execute(text("PRAGMA user_version")).scalar() or 0
    if uv != 202601:
        return False
    orgs = db.execute(select(func.distinct(Location.organization))).scalars().all()
    if not orgs:
        return True
    return all(o == DEMO_ORG_NAME for o in orgs)
