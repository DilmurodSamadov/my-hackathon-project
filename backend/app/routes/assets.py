from __future__ import annotations

import json
import re
import uuid
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import Response
from sqlalchemy import asc, desc, func, or_, select
from sqlalchemy.orm import Session, joinedload

from ..constants import (
    CONDITION_LABELS,
    DEMO_ORG_NAME,
    FUNDING_LABELS,
    TECH_CATEGORIES,
    condition_label,
    funding_label,
    normalize_condition,
    normalize_funding,
    status_label,
)
from ..database import UPLOAD_DIR, get_db
from ..models import (
    Asset,
    AssetHistory,
    Category,
    Employee,
    InventoryItem,
    Location,
    OpenDataPurchase,
)
from ..schemas import AssetCreate, AssetUpdate
from ..services.excel_service import export_assets_xlsx, parse_and_import_assets_excel
from ..services.inventory_service import format_location, get_active_session, utc_now_iso
from ..services.qr_service import (
    build_qr_payload,
    generate_label_pdf_bytes,
    generate_label_png_bytes,
    generate_qr_png_bytes,
    short_id,
)

router = APIRouter(prefix="/api/v1", tags=["assets"])


def _err(status_code: int, code: str, message: str, field: str | None = None):
    raise HTTPException(
        status_code=status_code,
        detail={"code": code, "message": message, "field": field},
    )


def _next_inventory_no(db: Session) -> str:
    inv_nos = db.execute(select(Asset.inventory_no)).scalars().all()
    max_num = 0
    for inv in inv_nos:
        m = re.match(r"^INV-(\d+)$", inv.strip().upper())
        if m:
            max_num = max(max_num, int(m.group(1)))
    return f"INV-{max_num + 1:03d}"


def _serialize_asset(a: Asset, latest_status_map: dict[str, dict[str, Any]] | None = None) -> dict[str, Any]:
    loc = a.location
    latest = (latest_status_map or {}).get(a.id)
    return {
        "id": a.id,
        "inventory_no": a.inventory_no,
        "name": a.name,
        "type": a.type,
        "category_id": a.category_id,
        "category_name": a.category.name if a.category else None,
        "manufacturer": a.manufacturer,
        "model": a.model,
        "serial_no": a.serial_no,
        "condition": a.condition,
        "condition_label": condition_label(a.condition),
        "image_url": f"/api/v1/assets/{a.id}/image" if a.image_path else None,
        "purchase_date": a.purchase_date,
        "cost_uzs": a.cost_uzs,
        "residual_uzs": a.residual_uzs,
        "funding": a.funding,
        "funding_label": funding_label(a.funding) if a.funding else None,
        "contract_no": a.contract_no,
        "purchase_id": a.purchase_id,
        "purchase_lot_no": a.purchase.lot_no if a.purchase else None,
        "purchase_link_note": "Shartli bog‘lanish" if a.purchase_id else None,
        "useful_months": a.useful_months,
        "warranty_months": a.warranty_months,
        "location_id": a.location_id,
        "organization": loc.organization if loc else DEMO_ORG_NAME,
        "building": loc.building if loc else None,
        "floor": loc.floor if loc else None,
        "department": loc.department if loc else None,
        "room": loc.room if loc else None,
        "location_label": format_location(loc),
        "responsible_id": a.responsible_id,
        "responsible_name": a.responsible.full_name if a.responsible else None,
        "responsible_position": a.responsible.position if a.responsible else None,
        "user_employee_id": a.user_employee_id,
        "user_employee_name": a.user_employee.full_name if a.user_employee else None,
        "assigned_on": a.assigned_on,
        "note": a.note,
        "qr_payload": build_qr_payload(a.id),
        "short_id": short_id(a.id),
        "session_status": latest["status"] if latest else None,
        "session_status_label": status_label(latest["status"]) if latest else None,
        "last_checked_at": latest["checked_at"] if latest else None,
        "created_at": a.created_at,
        "updated_at": a.updated_at,
    }


def _apply_asset_filters(
    stmt,
    *,
    q: str | None = None,
    category: str | None = None,
    category_id: int | None = None,
    building: str | None = None,
    department: str | None = None,
    room: str | None = None,
    location_id: int | None = None,
    responsible_id: int | None = None,
    condition: str | None = None,
    funding: str | None = None,
    purchase_year: str | None = None,
    min_value: int | None = None,
    max_value: int | None = None,
    purchase_lot: str | None = None,
    session_status: str | None = None,
    session_id: int | None = None,
    db: Session,
):
    stmt = stmt.join(Category, Category.id == Asset.category_id).join(Location, Location.id == Asset.location_id)
    if q and q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Asset.name.ilike(like),
                Asset.inventory_no.ilike(like),
                Asset.serial_no.ilike(like),
                Asset.model.ilike(like),
                Asset.manufacturer.ilike(like),
            )
        )
    if category_id:
        stmt = stmt.where(Asset.category_id == category_id)
    if category:
        stmt = stmt.where(Category.name == category)
    if building:
        stmt = stmt.where(Location.building == building)
    if department:
        stmt = stmt.where(Location.department == department)
    if room:
        stmt = stmt.where(Location.room == room)
    if location_id:
        stmt = stmt.where(Asset.location_id == location_id)
    if responsible_id:
        stmt = stmt.where(Asset.responsible_id == responsible_id)
    if condition:
        norm_c = normalize_condition(condition)
        if norm_c:
            stmt = stmt.where(Asset.condition == norm_c)
        else:
            stmt = stmt.where(Asset.condition == condition.upper())
    if funding:
        norm_f = normalize_funding(funding)
        stmt = stmt.where(Asset.funding == (norm_f or funding.upper()))
    if purchase_year:
        stmt = stmt.where(Asset.purchase_date.like(f"{purchase_year.strip()}%"))
    if min_value is not None:
        stmt = stmt.where(Asset.residual_uzs.is_not(None), Asset.residual_uzs >= min_value)
    if max_value is not None:
        stmt = stmt.where(Asset.residual_uzs.is_not(None), Asset.residual_uzs <= max_value)
    if purchase_lot:
        lot_id = (
            db.execute(select(OpenDataPurchase.id).where(OpenDataPurchase.lot_no == purchase_lot.strip()))
            .scalars()
            .first()
        )
        if lot_id is not None:
            stmt = stmt.where(Asset.purchase_id == lot_id)
        else:
            stmt = stmt.where(Asset.id == "__none__")
    if session_status:
        target_sid = session_id
        if target_sid is None:
            active = get_active_session(db)
            target_sid = active.id if active else None
        if target_sid is not None:
            matching_ids = (
                db.execute(
                    select(InventoryItem.asset_id).where(
                        InventoryItem.session_id == target_sid,
                        InventoryItem.status == session_status.upper(),
                    )
                )
                .scalars()
                .all()
            )
            stmt = stmt.where(Asset.id.in_(matching_ids)) if matching_ids else stmt.where(Asset.id == "__none__")
        else:
            stmt = stmt.where(Asset.id == "__none__")
    return stmt


@router.get("/lookups")
def get_lookups(db: Session = Depends(get_db)):
    employees = db.execute(select(Employee).order_by(Employee.full_name.asc())).scalars().all()
    categories = db.execute(select(Category).order_by(Category.name.asc())).scalars().all()
    locations = db.execute(select(Location).order_by(Location.id.asc())).scalars().all()
    purchases = db.execute(select(OpenDataPurchase).order_by(OpenDataPurchase.contract_date.desc())).scalars().all()
    years = sorted(
        {
            d[:4]
            for d in db.execute(select(Asset.purchase_date).where(Asset.purchase_date.is_not(None))).scalars().all()
            if d and len(d) >= 4
        },
        reverse=True,
    )
    buildings = sorted({l.building for l in locations})
    departments = sorted({l.department for l in locations})
    return {
        "organization": DEMO_ORG_NAME,
        "next_inventory_no": _next_inventory_no(db),
        "employees": [
            {"id": e.id, "full_name": e.full_name, "position": e.position, "department": e.department}
            for e in employees
        ],
        "categories": [
            {"id": c.id, "name": c.name, "serial_required": c.name in TECH_CATEGORIES}
            for c in categories
        ],
        "locations": [
            {
                "id": l.id,
                "organization": l.organization,
                "building": l.building,
                "floor": l.floor,
                "department": l.department,
                "room": l.room,
                "label": format_location(l),
            }
            for l in locations
        ],
        "buildings": buildings,
        "departments": departments,
        "years": years,
        "conditions": [{"code": k, "label": v} for k, v in CONDITION_LABELS.items()],
        "fundings": [{"code": k, "label": v} for k, v in FUNDING_LABELS.items()],
        "purchases": [
            {"id": p.id, "lot_no": p.lot_no, "subject": p.subject, "paid_uzs": p.paid_uzs}
            for p in purchases
        ],
    }


@router.get("/assets/export")
def export_assets(
    q: str | None = None,
    category: str | None = None,
    category_id: int | None = None,
    building: str | None = None,
    department: str | None = None,
    room: str | None = None,
    location_id: int | None = None,
    responsible_id: int | None = None,
    condition: str | None = None,
    funding: str | None = None,
    purchase_year: str | None = None,
    min_value: int | None = None,
    max_value: int | None = None,
    purchase_lot: str | None = None,
    session_status: str | None = None,
    session_id: int | None = None,
    db: Session = Depends(get_db),
):
    stmt = select(Asset).options(
        joinedload(Asset.category),
        joinedload(Asset.location),
        joinedload(Asset.responsible),
    )
    stmt = _apply_asset_filters(
        stmt,
        q=q,
        category=category,
        category_id=category_id,
        building=building,
        department=department,
        room=room,
        location_id=location_id,
        responsible_id=responsible_id,
        condition=condition,
        funding=funding,
        purchase_year=purchase_year,
        min_value=min_value,
        max_value=max_value,
        purchase_lot=purchase_lot,
        session_status=session_status,
        session_id=session_id,
        db=db,
    )
    assets = db.execute(stmt.order_by(Asset.inventory_no.asc())).scalars().all()
    data = export_assets_xlsx(assets)
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="jihozlar_reyestri.xlsx"'},
    )


@router.get("/assets")
def list_assets(
    q: str | None = None,
    category: str | None = None,
    category_id: int | None = None,
    building: str | None = None,
    department: str | None = None,
    room: str | None = None,
    location_id: int | None = None,
    responsible_id: int | None = None,
    condition: str | None = None,
    funding: str | None = None,
    purchase_year: str | None = None,
    min_value: int | None = None,
    max_value: int | None = None,
    purchase_lot: str | None = None,
    session_status: str | None = None,
    session_id: int | None = None,
    sort_by: str = "inventory_no",
    sort_dir: str = "asc",
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=200),
    db: Session = Depends(get_db),
):
    base_stmt = select(Asset)
    filtered_stmt = _apply_asset_filters(
        base_stmt,
        q=q,
        category=category,
        category_id=category_id,
        building=building,
        department=department,
        room=room,
        location_id=location_id,
        responsible_id=responsible_id,
        condition=condition,
        funding=funding,
        purchase_year=purchase_year,
        min_value=min_value,
        max_value=max_value,
        purchase_lot=purchase_lot,
        session_status=session_status,
        session_id=session_id,
        db=db,
    )

    total = db.execute(select(func.count()).select_from(filtered_stmt.subquery())).scalar() or 0

    sort_col_map = {
        "inventory_no": Asset.inventory_no,
        "name": Asset.name,
        "residual_uzs": Asset.residual_uzs,
        "cost_uzs": Asset.cost_uzs,
        "purchase_date": Asset.purchase_date,
        "created_at": Asset.created_at,
        "condition": Asset.condition,
    }
    sort_col = sort_col_map.get(sort_by, Asset.inventory_no)
    order_expr = desc(sort_col) if sort_dir.lower() == "desc" else asc(sort_col)

    items_stmt = (
        filtered_stmt.options(
            joinedload(Asset.category),
            joinedload(Asset.location),
            joinedload(Asset.responsible),
            joinedload(Asset.user_employee),
            joinedload(Asset.purchase),
        )
        .order_by(order_expr)
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    assets = db.execute(items_stmt).scalars().all()

    # Load active session statuses for visible items
    target_sid = session_id
    if target_sid is None:
        active = get_active_session(db)
        target_sid = active.id if active else None
    status_map: dict[str, dict[str, Any]] = {}
    if target_sid and assets:
        rows = db.execute(
            select(InventoryItem.asset_id, InventoryItem.status, InventoryItem.checked_at).where(
                InventoryItem.session_id == target_sid,
                InventoryItem.asset_id.in_([a.id for a in assets]),
            )
        ).all()
        status_map = {aid: {"status": st, "checked_at": ca} for aid, st, ca in rows}

    return {
        "items": [_serialize_asset(a, status_map) for a in assets],
        "total": int(total),
        "page": page,
        "page_size": page_size,
    }


@router.post("/assets", status_code=201)
def create_asset(payload: AssetCreate, db: Session = Depends(get_db)):
    category = db.get(Category, payload.category_id)
    if not category:
        _err(422, "CATEGORY_NOT_FOUND", "Kategoriya topilmadi", "category_id")

    norm_cond = normalize_condition(payload.condition)
    if not norm_cond:
        _err(422, "INVALID_CONDITION", "Noto‘g‘ri texnik holat qiymati", "condition")

    norm_funding = None
    if payload.funding:
        norm_funding = normalize_funding(payload.funding)
        if not norm_funding:
            _err(422, "INVALID_FUNDING", "Noto‘g‘ri moliyalashtirish manbasi", "funding")

    if category.name in TECH_CATEGORIES and not (payload.serial_no and payload.serial_no.strip()):
        _err(422, "SERIAL_REQUIRED", "Texnika jihozlari uchun seriya raqami majburiy", "serial_no")

    # Location resolve or create if building/room/department passed
    loc: Location | None = None
    if payload.location_id is not None:
        loc = db.get(Location, payload.location_id)
        if not loc:
            _err(422, "LOCATION_NOT_FOUND", "Tanlangan xona topilmadi", "location_id")
    elif payload.building and payload.department and payload.room:
        org = (payload.organization or DEMO_ORG_NAME).strip()
        loc = (
            db.execute(
                select(Location).where(
                    Location.organization == org,
                    Location.building == payload.building.strip(),
                    Location.department == payload.department.strip(),
                    Location.room == payload.room.strip(),
                )
            )
            .scalars()
            .first()
        )
        if not loc:
            loc = Location(
                organization=org,
                building=payload.building.strip(),
                floor=(payload.floor or "").strip() or None,
                department=payload.department.strip(),
                room=payload.room.strip(),
            )
            db.add(loc)
            db.flush()
    else:
        _err(422, "LOCATION_REQUIRED", "Bino, bo‘lim va xona majburiy", "location_id")

    resp_emp = db.get(Employee, payload.responsible_id)
    if not resp_emp:
        _err(422, "EMPLOYEE_NOT_FOUND", "Moddiy javobgar xodim topilmadi", "responsible_id")

    if payload.user_employee_id is not None and not db.get(Employee, payload.user_employee_id):
        _err(422, "EMPLOYEE_NOT_FOUND", "Foydalanuvchi xodim topilmadi", "user_employee_id")

    if payload.purchase_id is not None and not db.get(OpenDataPurchase, payload.purchase_id):
        _err(422, "PURCHASE_NOT_FOUND", "Ochiq xarid loti topilmadi", "purchase_id")

    inv_no = (payload.inventory_no or "").strip() or _next_inventory_no(db)
    existing_inv = (
        db.execute(select(Asset).where(func.upper(Asset.inventory_no) == inv_no.upper()))
        .scalars()
        .first()
    )
    if existing_inv:
        _err(
            409,
            "DUPLICATE_INVENTORY_NO",
            f"«{inv_no}» inventar raqami allaqachon mavjud. Boshqa noyob raqam kiriting.",
            "inventory_no",
        )

    warnings: list[str] = []
    clean_serial = payload.serial_no.strip() if payload.serial_no else None
    if clean_serial:
        dup_serial = (
            db.execute(select(Asset.inventory_no).where(func.upper(Asset.serial_no) == clean_serial.upper()))
            .scalars()
            .first()
        )
        if dup_serial:
            warnings.append(
                f"Diqqat: «{clean_serial}» seriya raqami «{dup_serial}» kartasida ham mavjud."
            )

    now = utc_now_iso()
    asset_id = str(uuid.uuid4())
    asset = Asset(
        id=asset_id,
        inventory_no=inv_no,
        name=payload.name.strip(),
        type=payload.type.strip(),
        category_id=category.id,
        manufacturer=(payload.manufacturer or "").strip() or None,
        model=(payload.model or "").strip() or None,
        serial_no=clean_serial,
        condition=norm_cond,
        image_path=None,
        purchase_date=payload.purchase_date,
        cost_uzs=payload.cost_uzs,
        residual_uzs=payload.residual_uzs,
        funding=norm_funding,
        contract_no=(payload.contract_no or "").strip() or None,
        purchase_id=payload.purchase_id,
        useful_months=payload.useful_months,
        warranty_months=payload.warranty_months,
        location_id=loc.id,
        responsible_id=resp_emp.id,
        user_employee_id=payload.user_employee_id,
        assigned_on=payload.assigned_on,
        note=(payload.note or "").strip() or None,
        created_at=now,
        updated_at=now,
    )
    db.add(asset)
    db.add(
        AssetHistory(
            asset_id=asset_id,
            session_id=None,
            action="CREATED",
            before_json=None,
            after_json=json.dumps(
                {
                    "inventory_no": inv_no,
                    "name": asset.name,
                    "location_id": loc.id,
                    "location_label": format_location(loc),
                    "responsible_id": resp_emp.id,
                    "responsible_name": resp_emp.full_name,
                    "condition": norm_cond,
                    "qr_payload": build_qr_payload(asset_id),
                },
                ensure_ascii=False,
            ),
            reason=asset.note or "Yangi jihoz ro‘yxatga olindi va QR yaratildi",
            created_at=now,
        )
    )
    db.commit()

    saved = (
        db.execute(
            select(Asset)
            .options(
                joinedload(Asset.category),
                joinedload(Asset.location),
                joinedload(Asset.responsible),
                joinedload(Asset.user_employee),
                joinedload(Asset.purchase),
            )
            .where(Asset.id == asset_id)
        )
        .scalars()
        .one()
    )
    data = _serialize_asset(saved)
    data["warnings"] = warnings
    return data


@router.get("/assets/{asset_id}")
def get_asset(asset_id: str, db: Session = Depends(get_db)):
    asset = (
        db.execute(
            select(Asset)
            .options(
                joinedload(Asset.category),
                joinedload(Asset.location),
                joinedload(Asset.responsible),
                joinedload(Asset.user_employee),
                joinedload(Asset.purchase),
            )
            .where(Asset.id == asset_id)
        )
        .scalars()
        .first()
    )
    if not asset:
        _err(404, "ASSET_NOT_FOUND", "Jihoz topilmadi")

    active = get_active_session(db)
    status_map = {}
    if active:
        row = db.execute(
            select(InventoryItem.asset_id, InventoryItem.status, InventoryItem.checked_at).where(
                InventoryItem.session_id == active.id,
                InventoryItem.asset_id == asset.id,
            )
        ).first()
        if row:
            status_map[asset.id] = {"status": row[1], "checked_at": row[2]}

    last_check = (
        db.execute(
            select(InventoryItem)
            .options(joinedload(InventoryItem.session), joinedload(InventoryItem.observed_location))
            .where(
                InventoryItem.asset_id == asset.id,
                InventoryItem.checked_at.is_not(None),
            )
            .order_by(InventoryItem.checked_at.desc())
            .limit(1)
        )
        .scalars()
        .first()
    )

    out = _serialize_asset(asset, status_map)
    out["last_inspection"] = (
        {
            "session_id": last_check.session_id,
            "session_name": last_check.session.name if last_check.session else None,
            "status": last_check.status,
            "status_label": status_label(last_check.status),
            "observed_location_label": format_location(last_check.observed_location)
            if last_check.observed_location
            else None,
            "checked_at": last_check.checked_at,
            "note": last_check.note,
        }
        if last_check
        else None
    )
    return out


@router.patch("/assets/{asset_id}")
def update_asset(asset_id: str, payload: AssetUpdate, db: Session = Depends(get_db)):
    asset = (
        db.execute(
            select(Asset)
            .options(
                joinedload(Asset.category),
                joinedload(Asset.location),
                joinedload(Asset.responsible),
                joinedload(Asset.user_employee),
                joinedload(Asset.purchase),
            )
            .where(Asset.id == asset_id)
        )
        .scalars()
        .first()
    )
    if not asset:
        _err(404, "ASSET_NOT_FOUND", "Jihoz topilmadi")

    before: dict[str, Any] = {}
    after: dict[str, Any] = {}
    fields = payload.model_dump(exclude_unset=True)
    reason = fields.pop("reason", None)

    if "inventory_no" in fields and fields["inventory_no"] is not None:
        new_inv = fields["inventory_no"].strip()
        if not new_inv:
            _err(422, "INVALID_INVENTORY_NO", "Inventar raqami bo‘sh bo‘lishi mumkin emas", "inventory_no")
        if new_inv.upper() != asset.inventory_no.upper():
            dup = (
                db.execute(select(Asset.id).where(func.upper(Asset.inventory_no) == new_inv.upper()))
                .scalars()
                .first()
            )
            if dup:
                _err(409, "DUPLICATE_INVENTORY_NO", f"«{new_inv}» allaqachon mavjud.", "inventory_no")
        fields["inventory_no"] = new_inv

    if "condition" in fields and fields["condition"] is not None:
        norm_c = normalize_condition(fields["condition"])
        if not norm_c:
            _err(422, "INVALID_CONDITION", "Noto‘g‘ri texnik holat", "condition")
        fields["condition"] = norm_c

    if "funding" in fields:
        if fields["funding"]:
            norm_f = normalize_funding(fields["funding"])
            if not norm_f:
                _err(422, "INVALID_FUNDING", "Noto‘g‘ri manba", "funding")
            fields["funding"] = norm_f
        else:
            fields["funding"] = None

    if "location_id" in fields and fields["location_id"] is not None:
        new_loc = db.get(Location, fields["location_id"])
        if not new_loc:
            _err(422, "LOCATION_NOT_FOUND", "Xona topilmadi", "location_id")

    if "responsible_id" in fields and fields["responsible_id"] is not None:
        if not db.get(Employee, fields["responsible_id"]):
            _err(422, "EMPLOYEE_NOT_FOUND", "Xodim topilmadi", "responsible_id")

    if "category_id" in fields and fields["category_id"] is not None:
        if not db.get(Category, fields["category_id"]):
            _err(422, "CATEGORY_NOT_FOUND", "Kategoriya topilmadi", "category_id")

    for k, new_val in fields.items():
        old_val = getattr(asset, k)
        if old_val != new_val:
            before[k] = old_val
            after[k] = new_val
            if k == "location_id":
                old_loc = db.get(Location, old_val) if old_val else None
                new_loc = db.get(Location, new_val) if new_val else None
                before["location_label"] = format_location(old_loc)
                after["location_label"] = format_location(new_loc)
            if k == "responsible_id":
                old_emp = db.get(Employee, old_val) if old_val else None
                new_emp = db.get(Employee, new_val) if new_val else None
                before["responsible_name"] = old_emp.full_name if old_emp else None
                after["responsible_name"] = new_emp.full_name if new_emp else None
            setattr(asset, k, new_val)

    if after:
        now = utc_now_iso()
        asset.updated_at = now
        action = "UPDATED"
        if "location_id" in after or "responsible_id" in after:
            action = "REASSIGNED"
        db.add(
            AssetHistory(
                asset_id=asset.id,
                session_id=None,
                action=action,
                before_json=json.dumps(before, ensure_ascii=False),
                after_json=json.dumps(after, ensure_ascii=False),
                reason=(reason or "Jihoz kartasi tahrirlandi").strip(),
                created_at=now,
            )
        )
        db.commit()

    refreshed = (
        db.execute(
            select(Asset)
            .options(
                joinedload(Asset.category),
                joinedload(Asset.location),
                joinedload(Asset.responsible),
                joinedload(Asset.user_employee),
                joinedload(Asset.purchase),
            )
            .where(Asset.id == asset_id)
        )
        .scalars()
        .one()
    )
    return _serialize_asset(refreshed)


@router.get("/assets/{asset_id}/history")
def get_asset_history(asset_id: str, db: Session = Depends(get_db)):
    if not db.get(Asset, asset_id):
        _err(404, "ASSET_NOT_FOUND", "Jihoz topilmadi")
    rows = (
        db.execute(
            select(AssetHistory)
            .where(AssetHistory.asset_id == asset_id)
            .order_by(AssetHistory.created_at.desc(), AssetHistory.id.desc())
        )
        .scalars()
        .all()
    )
    items = [
        {
            "id": r.id,
            "asset_id": r.asset_id,
            "session_id": r.session_id,
            "action": r.action,
            "before": json.loads(r.before_json) if r.before_json else None,
            "after": json.loads(r.after_json) if r.after_json else None,
            "reason": r.reason,
            "actor": "Demo operator",
            "created_at": r.created_at,
        }
        for r in rows
    ]
    return {"items": items, "total": len(items), "page": 1, "page_size": max(len(items), 1)}


@router.get("/assets/{asset_id}/qr")
def get_asset_qr(
    asset_id: str,
    format: str = Query("png", pattern="^(png|label|pdf)$"),
    download: bool = Query(False),
    db: Session = Depends(get_db),
):
    asset = (
        db.execute(select(Asset).options(joinedload(Asset.location)).where(Asset.id == asset_id))
        .scalars()
        .first()
    )
    if not asset:
        _err(404, "ASSET_NOT_FOUND", "Jihoz topilmadi")
    org = asset.location.organization if asset.location else DEMO_ORG_NAME

    if format == "pdf":
        content = generate_label_pdf_bytes(asset.id, asset.inventory_no, asset.name, org)
        media = "application/pdf"
        filename = f"{asset.inventory_no}_qr.pdf"
    elif format == "label":
        content = generate_label_png_bytes(asset.id, asset.inventory_no, asset.name, org)
        media = "image/png"
        filename = f"{asset.inventory_no}_label.png"
    else:
        content = generate_qr_png_bytes(asset.id)
        media = "image/png"
        filename = f"{asset.inventory_no}.png"

    disposition = "attachment" if download else "inline"
    return Response(
        content=content,
        media_type=media,
        headers={"Content-Disposition": f'{disposition}; filename="{filename}"'},
    )


@router.post("/assets/{asset_id}/image")
async def upload_asset_image(
    asset_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    asset = db.get(Asset, asset_id)
    if not asset:
        _err(404, "ASSET_NOT_FOUND", "Jihoz topilmadi")

    allowed = {".png", ".jpg", ".jpeg", ".webp"}
    ext = Path(file.filename or "").suffix.lower()
    if ext not in allowed:
        _err(422, "INVALID_IMAGE", "Faqat PNG, JPG yoki WEBP rasmlar qabul qilinadi", "file")

    data = await file.read()
    if len(data) > 5 * 1024 * 1024:
        _err(422, "IMAGE_TOO_LARGE", "Rasm hajmi 5 MB dan oshmasligi kerak", "file")

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    dest = UPLOAD_DIR / f"{asset.id}{ext}"
    dest.write_bytes(data)
    asset.image_path = dest.name
    asset.updated_at = utc_now_iso()
    db.commit()
    return {"image_url": f"/api/v1/assets/{asset.id}/image"}


@router.get("/assets/{asset_id}/image")
def get_asset_image(asset_id: str, db: Session = Depends(get_db)):
    asset = db.get(Asset, asset_id)
    if not asset or not asset.image_path:
        _err(404, "IMAGE_NOT_FOUND", "Rasm topilmadi")
    path = (UPLOAD_DIR / asset.image_path).resolve()
    if not path.exists() or not str(path).startswith(str(UPLOAD_DIR.resolve())):
        _err(404, "IMAGE_NOT_FOUND", "Rasm fayli topilmadi")
    ext = path.suffix.lower()
    media = {
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".webp": "image/webp",
    }.get(ext, "application/octet-stream")
    return Response(content=path.read_bytes(), media_type=media)


@router.post("/assets/import")
async def import_assets(
    preview: bool = Query(True),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    filename = file.filename or "import.xlsx"
    if not filename.lower().endswith((".xlsx", ".csv")):
        _err(422, "INVALID_FILE_TYPE", "Faqat .xlsx yoki .csv fayl yuklang", "file")
    data = await file.read()
    try:
        result = parse_and_import_assets_excel(db, data, filename, preview=preview)
    except Exception as exc:
        _err(422, "PARSE_ERROR", f"Faylni o‘qishda xatolik: {exc}", "file")
    return result
