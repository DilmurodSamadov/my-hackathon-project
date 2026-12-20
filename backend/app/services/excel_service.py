from __future__ import annotations

import csv
import io
import json
import uuid
from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from ..constants import (
    DEMO_ORG_NAME,
    REPORT_TYPES,
    condition_label,
    format_uzs,
    funding_label,
    normalize_condition,
    normalize_funding,
    status_label,
)
from ..models import (
    Asset,
    AssetHistory,
    Category,
    Employee,
    InventoryItem,
    InventoryScan,
    InventorySession,
    Location,
)
from ..schemas import validate_iso_date
from .inventory_service import format_location, serialize_session_item, utc_now_iso

TASHKENT_TZ = ZoneInfo("Asia/Tashkent")


def fmt_date_ddmmyyyy(iso_val: str | None) -> str:
    if not iso_val:
        return "—"
    s = iso_val.strip()
    try:
        if "T" in s:
            dt = datetime.fromisoformat(s.replace("Z", "+00:00")).astimezone(TASHKENT_TZ)
            return dt.strftime("%d.%m.%Y %H:%M")
        parts = s.split("-")
        if len(parts) == 3:
            return f"{parts[2]}.{parts[1]}.{parts[0]}"
    except ValueError:
        return s
    return s


def build_report_data(
    db: Session,
    *,
    session_id: int,
    report_type: str = "general",
    department: str | None = None,
    location_id: int | None = None,
    responsible_id: int | None = None,
    status_filter: str | None = None,
    search: str | None = None,
) -> dict[str, Any]:
    if report_type not in REPORT_TYPES:
        report_type = "general"
    session_obj = db.get(InventorySession, session_id)
    if not session_obj:
        raise ValueError("Sessiya topilmadi")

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
    items = db.execute(stmt).scalars().all()
    rows = [serialize_session_item(it) for it in items]

    # Report-type filtering
    if report_type == "unverified":
        rows = [r for r in rows if r["status"] == "UNVERIFIED"]
    elif report_type == "missing":
        rows = [r for r in rows if r["status"] == "MISSING"]
    elif report_type == "discrepancies":
        rows = [r for r in rows if r["status"] in ("UNVERIFIED", "MISPLACED", "UNDER_REVIEW", "MISSING")]

    # User filters
    if department:
        rows = [r for r in rows if r.get("expected_department") == department]
    if location_id:
        rows = [r for r in rows if r.get("expected_location_id") == location_id]
    if responsible_id:
        rows = [r for r in rows if r.get("responsible_id") == responsible_id]
    if status_filter:
        rows = [r for r in rows if r.get("status") == status_filter.upper()]
    if search:
        q = search.strip().lower()
        rows = [
            r
            for r in rows
            if q in (r.get("inventory_no") or "").lower()
            or q in (r.get("name") or "").lower()
            or q in (r.get("serial_no") or "").lower()
            or q in (r.get("responsible_name") or "").lower()
        ]

    # Sort deterministically by inventory_no
    rows.sort(key=lambda r: r.get("inventory_no") or "")

    now_local = datetime.now(TASHKENT_TZ).strftime("%d.%m.%Y %H:%M")
    is_preliminary = session_obj.state != "CLOSED"
    filters_desc_parts = []
    if department:
        filters_desc_parts.append(f"Bo‘lim: {department}")
    if location_id:
        loc = db.get(Location, location_id)
        if loc:
            filters_desc_parts.append(f"Xona: {loc.room}")
    if responsible_id:
        emp = db.get(Employee, responsible_id)
        if emp:
            filters_desc_parts.append(f"Mas’ul: {emp.full_name}")
    if status_filter:
        filters_desc_parts.append(f"Holat: {status_label(status_filter.upper())}")
    if search:
        filters_desc_parts.append(f"Qidiruv: {search}")
    filters_desc = "; ".join(filters_desc_parts) if filters_desc_parts else "Filtr qo‘llanmagan"

    headers: list[str]
    table_rows: list[list[Any]] = []
    total_residual = 0
    unknown_count = 0

    if report_type == "responsible":
        headers = [
            "Mas’ul xodim",
            "Jami biriktirilgan",
            "Ko‘rilgan",
            "Tekshirilmagan",
            "Boshqa xonada",
            "Kamomad",
            "Jami qoldiq qiymati (so‘m)",
        ]
        grouped: dict[str, dict[str, Any]] = {}
        for r in rows:
            name = r["responsible_name"] or "Noma’lum"
            g = grouped.setdefault(
                name,
                {"total": 0, "seen": 0, "unv": 0, "mis": 0, "missing": 0, "val": 0, "unk": 0},
            )
            g["total"] += 1
            if r["status"] in ("VERIFIED", "MISPLACED"):
                g["seen"] += 1
            if r["status"] == "UNVERIFIED":
                g["unv"] += 1
            if r["status"] == "MISPLACED":
                g["mis"] += 1
            if r["status"] == "MISSING":
                g["missing"] += 1
            if r["residual_uzs"] is not None:
                g["val"] += int(r["residual_uzs"])
                total_residual += int(r["residual_uzs"])
            else:
                g["unk"] += 1
                unknown_count += 1
        for name in sorted(grouped.keys()):
            g = grouped[name]
            table_rows.append([name, g["total"], g["seen"], g["unv"], g["mis"], g["missing"], g["val"]])
    elif report_type == "departments":
        headers = [
            "Bo‘lim",
            "Jihoz soni",
            "Ko‘rilgan",
            "Tekshirilmagan",
            "Kamomad",
            "Jami qoldiq qiymati (so‘m)",
        ]
        grouped = {}
        for r in rows:
            dept = r["expected_department"] or "Noma’lum"
            g = grouped.setdefault(dept, {"total": 0, "seen": 0, "unv": 0, "missing": 0, "val": 0})
            g["total"] += 1
            if r["status"] in ("VERIFIED", "MISPLACED"):
                g["seen"] += 1
            if r["status"] == "UNVERIFIED":
                g["unv"] += 1
            if r["status"] == "MISSING":
                g["missing"] += 1
            if r["residual_uzs"] is not None:
                g["val"] += int(r["residual_uzs"])
                total_residual += int(r["residual_uzs"])
            else:
                unknown_count += 1
        for dept in sorted(grouped.keys()):
            g = grouped[dept]
            table_rows.append([dept, g["total"], g["seen"], g["unv"], g["missing"], g["val"]])
    elif report_type == "condition":
        headers = [
            "Inventar raqami",
            "Jihoz nomi",
            "Bo‘lim",
            "Xona",
            "Mas’ul",
            "Texnik holat",
            "Tekshiruv holati",
            "Qoldiq qiymati (so‘m)",
            "Izoh",
        ]
        for r in rows:
            cond = r["observed_condition_label"] or r["snapshot_condition_label"] or "—"
            val = r["residual_uzs"]
            if val is not None:
                total_residual += int(val)
            else:
                unknown_count += 1
            table_rows.append(
                [
                    r["inventory_no"],
                    r["name"],
                    r["expected_department"] or "—",
                    r["expected_room"] or "—",
                    r["responsible_name"] or "—",
                    cond,
                    r["status_label"],
                    val if val is not None else "",
                    r["note"] or "",
                ]
            )
    else:
        headers = [
            "Inventar raqami",
            "Jihoz nomi",
            "Kutilgan xona",
            "Haqiqiy xona",
            "Mas’ul",
            "Tekshiruv holati",
            "Texnik holat",
            "Qoldiq qiymati (so‘m)",
            "Izoh",
        ]
        for r in rows:
            val = r["residual_uzs"]
            if val is not None:
                total_residual += int(val)
            else:
                unknown_count += 1
            table_rows.append(
                [
                    r["inventory_no"],
                    r["name"],
                    r["expected_location_label"],
                    r["observed_location_label"] or "—",
                    r["responsible_name"] or "—",
                    r["status_label"],
                    r["observed_condition_label"] or r["snapshot_condition_label"] or "—",
                    val if val is not None else "",
                    r["note"] or "",
                ]
            )

    extra_rows = []
    if report_type in ("general", "discrepancies"):
        extras = (
            db.execute(
                select(InventoryScan)
                .options(joinedload(InventoryScan.observed_location), joinedload(InventoryScan.asset))
                .where(InventoryScan.session_id == session_id, InventoryScan.result == "EXTRA")
                .order_by(InventoryScan.scanned_at.asc())
            )
            .scalars()
            .all()
        )
        seen_raw: set[str] = set()
        for ex in extras:
            if ex.raw_code in seen_raw:
                continue
            seen_raw.add(ex.raw_code)
            extra_rows.append(
                {
                    "raw_code": ex.raw_code,
                    "asset_name": ex.asset.name if ex.asset else "Bazada topilmagan",
                    "observed_location": format_location(ex.observed_location) if ex.observed_location else "—",
                    "scanned_at": fmt_date_ddmmyyyy(ex.scanned_at),
                    "note": ex.note or "",
                }
            )

    return {
        "organization": DEMO_ORG_NAME,
        "title": REPORT_TYPES[report_type],
        "report_type": report_type,
        "session_id": session_obj.id,
        "session_name": session_obj.name,
        "session_state": session_obj.state,
        "is_preliminary": is_preliminary,
        "generated_at": now_local,
        "filters": filters_desc,
        "headers": headers,
        "rows": table_rows,
        "row_count": len(table_rows),
        "total_residual_uzs": total_residual,
        "unknown_residual_count": unknown_count,
        "extra_rows": extra_rows,
    }


def export_report_xlsx(report: dict[str, Any]) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "Hisobot"

    header_fill = PatternFill(start_color="102A43", end_color="102A43", fill_type="solid")
    sub_fill = PatternFill(start_color="EFF6FF", end_color="EFF6FF", fill_type="solid")
    warn_fill = PatternFill(start_color="FEF3C7", end_color="FEF3C7", fill_type="solid")
    total_fill = PatternFill(start_color="F5F7FA", end_color="F5F7FA", fill_type="solid")
    thin = Side(border_style="thin", color="D0D5DD")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)

    num_cols = max(len(report["headers"]), 2)
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=num_cols)
    t_cell = ws.cell(row=1, column=1, value=f"{report['organization']} — {report['title']}")
    t_cell.font = Font(name="Calibri", size=14, bold=True, color="102A43")
    t_cell.alignment = Alignment(horizontal="left", vertical="center")
    ws.row_dimensions[1].height = 28

    meta_lines = [
        f"Sessiya: {report['session_name']} | Holat: {report['session_state']}",
        f"Sana: {report['generated_at']} | Filtrlar: {report['filters']}",
    ]
    r_idx = 2
    for line in meta_lines:
        ws.merge_cells(start_row=r_idx, start_column=1, end_row=r_idx, end_column=num_cols)
        c = ws.cell(row=r_idx, column=1, value=line)
        c.font = Font(name="Calibri", size=10, color="475467")
        c.fill = sub_fill
        ws.row_dimensions[r_idx].height = 20
        r_idx += 1

    if report["is_preliminary"]:
        ws.merge_cells(start_row=r_idx, start_column=1, end_row=r_idx, end_column=num_cols)
        c = ws.cell(row=r_idx, column=1, value="Dastlabki natija — sessiya hali yopilmagan")
        c.font = Font(name="Calibri", size=10, bold=True, color="B54708")
        c.fill = warn_fill
        ws.row_dimensions[r_idx].height = 20
        r_idx += 1

    r_idx += 1
    header_row = r_idx
    for col_i, h in enumerate(report["headers"], start=1):
        cell = ws.cell(row=header_row, column=col_i, value=h)
        cell.font = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
        cell.border = border
    ws.row_dimensions[header_row].height = 26

    data_start = header_row + 1
    val_col_idx = None
    for idx, h in enumerate(report["headers"], start=1):
        if "so‘m" in h.lower():
            val_col_idx = idx

    for offset, row_vals in enumerate(report["rows"]):
        cur = data_start + offset
        for col_i, val in enumerate(row_vals, start=1):
            cell = ws.cell(row=cur, column=col_i, value=val)
            cell.font = Font(name="Calibri", size=10, color="182230")
            cell.border = border
            if col_i == val_col_idx and isinstance(val, (int, float)):
                cell.number_format = '#,##0'
                cell.alignment = Alignment(horizontal="right", vertical="center")
            elif isinstance(val, (int, float)) and report["report_type"] in ("responsible", "departments"):
                cell.alignment = Alignment(horizontal="right", vertical="center")
            else:
                cell.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)

    total_row = data_start + len(report["rows"])
    ws.cell(row=total_row, column=1, value=f"Jami satrlar: {report['row_count']}").font = Font(
        name="Calibri", size=10, bold=True
    )
    for col_i in range(1, num_cols + 1):
        c = ws.cell(row=total_row, column=col_i)
        c.fill = total_fill
        c.border = border
    if val_col_idx:
        t_val = ws.cell(row=total_row, column=val_col_idx, value=report["total_residual_uzs"])
        t_val.font = Font(name="Calibri", size=10, bold=True)
        t_val.number_format = '#,##0'
        t_val.alignment = Alignment(horizontal="right", vertical="center")

    if report["unknown_residual_count"] > 0:
        unk_row = total_row + 1
        ws.merge_cells(start_row=unk_row, start_column=1, end_row=unk_row, end_column=num_cols)
        uc = ws.cell(
            row=unk_row,
            column=1,
            value=f"Qoldiq qiymati noma’lum jihozlar soni: {report['unknown_residual_count']} ta",
        )
        uc.font = Font(name="Calibri", size=9, italic=True, color="475467")

    for col_i in range(1, num_cols + 1):
        max_len = len(str(report["headers"][col_i - 1]))
        for row_vals in report["rows"][:200]:
            s = str(row_vals[col_i - 1] if col_i - 1 < len(row_vals) else "")
            if len(s) > max_len:
                max_len = len(s)
        ws.column_dimensions[get_column_letter(col_i)].width = min(max(max_len + 4, 14), 42)

    ws.freeze_panes = f"A{data_start}"

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def export_report_csv(report: dict[str, Any]) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([f"{report['organization']} — {report['title']}"])
    writer.writerow([f"Sessiya: {report['session_name']}", f"Sana: {report['generated_at']}", f"Filtrlar: {report['filters']}"])
    if report["is_preliminary"]:
        writer.writerow(["Dastlabki natija — sessiya hali yopilmagan"])
    writer.writerow([])
    writer.writerow(report["headers"])
    for row in report["rows"]:
        writer.writerow(row)
    writer.writerow([])
    writer.writerow(["Jami satrlar", report["row_count"], "Jami qoldiq qiymati", format_uzs(report["total_residual_uzs"])])
    return buf.getvalue().encode("utf-8-sig")


def export_assets_xlsx(assets: list[Asset]) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "Jihozlar"
    headers = [
        "Inventar raqami",
        "Nomi",
        "Kategoriya",
        "Turi",
        "Seriya raqami",
        "Bino",
        "Bo‘lim",
        "Xona",
        "Mas’ul",
        "Texnik holat",
        "Xarid qiymati (so‘m)",
        "Qoldiq qiymati (so‘m)",
        "Manba",
        "Biriktirilgan sana",
    ]
    header_fill = PatternFill(start_color="102A43", end_color="102A43", fill_type="solid")
    for idx, h in enumerate(headers, start=1):
        c = ws.cell(row=1, column=idx, value=h)
        c.font = Font(bold=True, color="FFFFFF")
        c.fill = header_fill
    for r_i, a in enumerate(assets, start=2):
        vals = [
            a.inventory_no,
            a.name,
            a.category.name if a.category else "",
            a.type,
            a.serial_no or "",
            a.location.building if a.location else "",
            a.location.department if a.location else "",
            a.location.room if a.location else "",
            a.responsible.full_name if a.responsible else "",
            condition_label(a.condition),
            a.cost_uzs if a.cost_uzs is not None else "",
            a.residual_uzs if a.residual_uzs is not None else "",
            funding_label(a.funding) if a.funding else "",
            fmt_date_ddmmyyyy(a.assigned_on),
        ]
        for c_i, v in enumerate(vals, start=1):
            cell = ws.cell(row=r_i, column=c_i, value=v)
            if c_i in (11, 12) and isinstance(v, (int, float)):
                cell.number_format = '#,##0'
                cell.alignment = Alignment(horizontal="right")
    for col_i in range(1, len(headers) + 1):
        ws.column_dimensions[get_column_letter(col_i)].width = 20
    ws.freeze_panes = "A2"
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _pick(row_map: dict[str, Any], *aliases: str) -> Any:
    for a in aliases:
        if a in row_map and row_map[a] not in (None, ""):
            return row_map[a]
    return None


def _parse_int_or_none(val: Any) -> int | None:
    if val is None or str(val).strip() == "":
        return None
    s = str(val).replace(" ", "").replace("\u00a0", "").replace(",", "")
    num = int(float(s))
    return num


def parse_and_import_assets_excel(
    db: Session,
    file_bytes: bytes,
    filename: str,
    *,
    preview: bool = True,
) -> dict[str, Any]:
    """Excel/CSV fayldan jihozlarni tekshirish (preview=True) yoki import qilish (preview=False)."""
    raw_rows: list[tuple[int, dict[str, Any]]] = []
    if filename.lower().endswith(".csv"):
        text = file_bytes.decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(text))
        for idx, row in enumerate(reader, start=2):
            raw_rows.append((idx, {str(k).strip().lower(): v for k, v in row.items() if k is not None}))
    else:
        wb = load_workbook(io.BytesIO(file_bytes), data_only=True)
        ws = wb.active
        rows_iter = list(ws.iter_rows(values_only=True))
        if not rows_iter:
            return {"preview": preview, "total_rows": 0, "valid_count": 0, "error_count": 1, "errors": [{"row": 1, "field": "file", "message": "Fayl bo‘sh"}], "valid_rows": [], "imported_count": 0}
        headers = [str(h or "").strip().lower() for h in rows_iter[0]]
        for idx, r in enumerate(rows_iter[1:], start=2):
            if not any(v is not None and str(v).strip() != "" for v in r):
                continue
            raw_rows.append((idx, {headers[i]: r[i] for i in range(min(len(headers), len(r)))}))

    categories = {c.name.lower(): c for c in db.execute(select(Category)).scalars().all()}
    employees = {e.full_name.lower(): e for e in db.execute(select(Employee)).scalars().all()}
    locations = db.execute(select(Location)).scalars().all()
    loc_by_room = {l.room.lower(): l for l in locations}
    loc_by_full = {(l.building.lower(), l.room.lower()): l for l in locations}
    existing_inv = set(
        x.upper() for x in db.execute(select(Asset.inventory_no)).scalars().all()
    )
    seen_in_file: set[str] = set()

    valid_rows: list[dict[str, Any]] = []
    errors: list[dict[str, Any]] = []

    for row_num, rmap in raw_rows:
        inv = str(_pick(rmap, "inventory_no", "inventar raqami", "inventar") or "").strip()
        name = str(_pick(rmap, "name", "nom", "nomi", "jihoz nomi") or "").strip()
        cat_name = str(_pick(rmap, "category", "kategoriya") or "").strip()
        room_val = str(_pick(rmap, "room", "xona") or "").strip()
        bldg_val = str(_pick(rmap, "building", "bino") or "").strip()
        resp_val = str(_pick(rmap, "responsible", "mas’ul", "mas'ul", "moddiy javobgar") or "").strip()
        type_val = str(_pick(rmap, "type", "tur", "turi") or cat_name or "Jihoz").strip()
        serial_val = str(_pick(rmap, "serial_no", "seriya", "seriya raqami") or "").strip() or None
        cond_raw = str(_pick(rmap, "condition", "holat", "texnik holat") or "WORKING").strip()
        cond = normalize_condition(cond_raw)
        funding_raw = str(_pick(rmap, "funding", "manba") or "").strip() or None
        funding = normalize_funding(funding_raw) if funding_raw else None
        assigned_raw = str(_pick(rmap, "assigned_on", "biriktirish sanasi") or datetime.now().strftime("%Y-%m-%d")).strip()
        pdate_raw = str(_pick(rmap, "purchase_date", "xarid sanasi") or "").strip() or None

        row_errs = []
        if not inv:
            row_errs.append(("inventory_no", "Inventar raqami kiritilmagan"))
        elif inv.upper() in existing_inv:
            row_errs.append(("inventory_no", f"{inv} bazada allaqachon mavjud"))
        elif inv.upper() in seen_in_file:
            row_errs.append(("inventory_no", f"{inv} fayl ichida takrorlangan"))

        if not name:
            row_errs.append(("name", "Jihoz nomi kiritilmagan"))

        cat = categories.get(cat_name.lower()) if cat_name else None
        if not cat:
            row_errs.append(("category", f"Kategoriya topilmadi: «{cat_name}»"))

        loc = None
        if bldg_val and room_val:
            loc = loc_by_full.get((bldg_val.lower(), room_val.lower()))
        if not loc and room_val:
            loc = loc_by_room.get(room_val.lower())
        if not loc:
            row_errs.append(("location", f"Joylashuv (xona) topilmadi: «{room_val}»"))

        emp = employees.get(resp_val.lower()) if resp_val else None
        if not emp:
            row_errs.append(("responsible", f"Mas’ul xodim topilmadi: «{resp_val}»"))

        if not cond:
            row_errs.append(("condition", f"Noto‘g‘ri texnik holat: «{cond_raw}»"))

        cost_uzs = None
        res_uzs = None
        try:
            cost_uzs = _parse_int_or_none(_pick(rmap, "cost_uzs", "xarid qiymati"))
            if cost_uzs is not None and cost_uzs < 0:
                row_errs.append(("cost_uzs", "Xarid qiymati manfiy bo‘lishi mumkin emas"))
        except ValueError:
            row_errs.append(("cost_uzs", "Xarid qiymati son bo‘lishi kerak"))

        try:
            res_uzs = _parse_int_or_none(_pick(rmap, "residual_uzs", "qoldiq qiymati"))
            if res_uzs is not None and res_uzs < 0:
                row_errs.append(("residual_uzs", "Qoldiq qiymati manfiy bo‘lishi mumkin emas"))
        except ValueError:
            row_errs.append(("residual_uzs", "Qoldiq qiymati son bo‘lishi kerak"))

        try:
            assigned_on = validate_iso_date(assigned_raw) or datetime.now().strftime("%Y-%m-%d")
        except ValueError:
            assigned_on = None
            row_errs.append(("assigned_on", f"Noto‘g‘ri sana: {assigned_raw}"))

        try:
            purchase_date = validate_iso_date(pdate_raw)
        except ValueError:
            purchase_date = None
            row_errs.append(("purchase_date", f"Noto‘g‘ri xarid sanasi: {pdate_raw}"))

        if row_errs:
            for field, msg in row_errs:
                errors.append({"row": row_num, "inventory_no": inv, "field": field, "message": msg})
        else:
            seen_in_file.add(inv.upper())
            valid_rows.append(
                {
                    "row": row_num,
                    "inventory_no": inv,
                    "name": name,
                    "type": type_val,
                    "category_id": cat.id,
                    "category_name": cat.name,
                    "serial_no": serial_val,
                    "condition": cond,
                    "cost_uzs": cost_uzs,
                    "residual_uzs": res_uzs if res_uzs is not None else cost_uzs,
                    "funding": funding,
                    "purchase_date": purchase_date,
                    "location_id": loc.id,
                    "location_label": format_location(loc),
                    "responsible_id": emp.id,
                    "responsible_name": emp.full_name,
                    "assigned_on": assigned_on,
                }
            )

    imported_count = 0
    if not preview and valid_rows and not errors:
        now = utc_now_iso()
        for vr in valid_rows:
            aid = str(uuid.uuid4())
            asset = Asset(
                id=aid,
                inventory_no=vr["inventory_no"],
                name=vr["name"],
                type=vr["type"],
                category_id=vr["category_id"],
                serial_no=vr["serial_no"],
                condition=vr["condition"],
                purchase_date=vr["purchase_date"],
                cost_uzs=vr["cost_uzs"],
                residual_uzs=vr["residual_uzs"],
                funding=vr["funding"],
                location_id=vr["location_id"],
                responsible_id=vr["responsible_id"],
                assigned_on=vr["assigned_on"],
                created_at=now,
                updated_at=now,
            )
            db.add(asset)
            db.add(
                AssetHistory(
                    asset_id=aid,
                    session_id=None,
                    action="IMPORT_CREATED",
                    before_json=None,
                    after_json=json.dumps({"inventory_no": vr["inventory_no"], "name": vr["name"]}, ensure_ascii=False),
                    reason=f"Excel/CSV import ({filename})",
                    created_at=now,
                )
            )
            imported_count += 1
        db.commit()

    return {
        "preview": preview,
        "filename": filename,
        "total_rows": len(raw_rows),
        "valid_count": len(valid_rows),
        "error_count": len(errors),
        "errors": errors,
        "valid_rows": valid_rows[:100],
        "imported_count": imported_count,
    }
