from __future__ import annotations

import argparse
import csv
import json
import sys
import uuid
from pathlib import Path

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

# Allow running directly from project root or backend dir
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.constants import (
    DEMO_DB_USER_VERSION,
    DEMO_ORG_NAME,
    PUBLIC_PROCUREMENT_SOURCE_URL,
    condition_label,
)
from app.database import DATA_DIR, DEMO_QR_DIR, Base, SessionLocal, engine, get_db_path, init_db
from app.models import (
    Asset,
    AssetHistory,
    Category,
    Employee,
    InventoryItem,
    InventoryScan,
    InventorySession,
    Location,
    OpenDataPurchase,
)
from app.services.inventory_service import (
    asset_to_snapshot,
    is_demo_database,
    utc_now_iso,
)
from app.services.qr_service import build_qr_payload, save_demo_qr_files

INV_098_UUID = "550e8400-e29b-41d4-a716-446655440000"
DEMO_NAMESPACE = uuid.UUID("a3f1d0b2-8f4e-4d9c-9a21-202612200001")


def _det_uuid(inv_no: str) -> str:
    if inv_no == "INV-098":
        return INV_098_UUID
    return str(uuid.uuid5(DEMO_NAMESPACE, inv_no))


EMPLOYEES_DATA = [
    ("Alimov Sardor", "Katta buxgalter", "Buxgalteriya"),
    ("Karimova Dilnoza", "Buxgalter", "Buxgalteriya"),
    ("Rahimov Bekzod", "Tizim ma’muri", "Axborot texnologiyalari"),
    ("Yusupova Madina", "AT mutaxassisi", "Axborot texnologiyalari"),
    ("Toshmatov Javohir", "Tarmoq muhandisi", "Axborot texnologiyalari"),
    ("Qodirova Nilufar", "Bo‘lim boshlig‘i", "Ma’muriyat"),
    ("Sobirov Otabek", "Ish yurituvchi", "Ma’muriyat"),
    ("Ismoilova Zarina", "Kutubxonachi", "Kutubxona"),
    ("Xasanov Rustam", "Katta kutubxonachi", "Kutubxona"),
    ("Mirzayev Ulug‘bek", "Iqtisodchi", "Moliya va reja"),
    ("Nazarova Kamola", "Moliyachi", "Moliya va reja"),
    ("Ergashev Aziz", "Xo‘jalik mudiri", "Umumiy bo‘lim"),
]

# Exact 10 rooms, 3 buildings, 6 departments; id=3 is 305-xona for INV-098
LOCATIONS_DATA = [
    (DEMO_ORG_NAME, "Asosiy bino", "1-qavat", "Buxgalteriya", "101-xona"),
    (DEMO_ORG_NAME, "Asosiy bino", "2-qavat", "Ma’muriyat", "204-xona"),
    (DEMO_ORG_NAME, "Asosiy bino", "3-qavat", "Axborot texnologiyalari", "305-xona"),  # id=3
    (DEMO_ORG_NAME, "Asosiy bino", "3-qavat", "Axborot texnologiyalari", "306-xona"),
    (DEMO_ORG_NAME, "O‘quv korpusi B", "1-qavat", "Kutubxona", "102-xona"),
    (DEMO_ORG_NAME, "O‘quv korpusi B", "2-qavat", "Axborot texnologiyalari", "208-xona"),
    (DEMO_ORG_NAME, "O‘quv korpusi B", "3-qavat", "Umumiy bo‘lim", "310-xona"),
    (DEMO_ORG_NAME, "Ilmiy laboratoriya", "1-qavat", "Axborot texnologiyalari", "105-xona"),
    (DEMO_ORG_NAME, "Ilmiy laboratoriya", "2-qavat", "Moliya va reja", "201-xona"),
    (DEMO_ORG_NAME, "Ilmiy laboratoriya", "2-qavat", "Umumiy bo‘lim", "212-xona"),
]

CATEGORIES_DATA = ["Kompyuter", "Printer", "Mebel", "Tarmoq", "Boshqa"]


def _load_public_procurement_rows() -> list[dict]:
    csv_path = DATA_DIR / "public_procurement.csv"
    if not csv_path.exists():
        return [
            {
                "buyer_stir": "201212670",
                "lot_no": "252010084152351",
                "subject": "Noutbuk",
                "contract_date": "2025-02-09",
                "initial_uzs": 15000000,
                "paid_uzs": 6990000,
                "funding": "MIBdan ajratma",
                "source_url": PUBLIC_PROCUREMENT_SOURCE_URL,
            },
            {
                "buyer_stir": "201212670",
                "lot_no": "252010084177422",
                "subject": "Noutbuk",
                "contract_date": "2025-02-13",
                "initial_uzs": 20000000,
                "paid_uzs": 10990000,
                "funding": "MIBdan ajratma",
                "source_url": PUBLIC_PROCUREMENT_SOURCE_URL,
            },
        ]
    rows = []
    with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            rows.append(
                {
                    "buyer_stir": r["buyer_stir"].strip(),
                    "lot_no": r["lot_no"].strip(),
                    "subject": r["subject"].strip(),
                    "contract_date": r["contract_date"].strip(),
                    "initial_uzs": int(r["initial_uzs"]),
                    "paid_uzs": int(r["paid_uzs"]),
                    "funding": r["funding"].strip(),
                    "source_url": (r.get("source_url") or PUBLIC_PROCUREMENT_SOURCE_URL).strip(),
                }
            )
    return rows


def _build_asset_specs() -> list[dict]:
    """
    Jami 100 ta aktiv:
    - Kompyuter: 40
    - Printer: 15
    - Mebel: 25
    - Tarmoq: 10
    - Boshqa: 10
    INV-098: Kompyuter / Noutbuk, location_id=3, UUID=550e8400-e29b-41d4-a716-446655440000
    INV-099: Printer, boshqa mas’ul
    INV-100: Tarmoq, boshqa mas’ul
    """
    pool: list[dict] = []

    # 39 computers (plus INV-098 makes 40)
    comp_models = [
        ("Noutbuk", "Lenovo", "ThinkPad E14 Gen 5", 9800000, 7400000),
        ("Noutbuk", "HP", "ProBook 450 G10", 10990000, 8200000),
        ("Stol kompyuteri", "Dell", "OptiPlex 7010", 8500000, 5600000),
        ("Monoblok", "ASUS", "ExpertCenter E5", 9200000, 6900000),
        ("Monitor", "LG", "24MP400-B", 1850000, 1200000),
    ]
    for i in range(39):
        typ, mfg, mdl, cost, res = comp_models[i % len(comp_models)]
        pool.append(
            {
                "category": "Kompyuter",
                "type": typ,
                "name": f"{typ} {mfg} {mdl}",
                "manufacturer": mfg,
                "model": mdl,
                "serial_prefix": f"SN-PC-{1001 + i}",
                "cost_uzs": cost,
                "residual_uzs": res,
                "useful_months": 60,
                "warranty_months": 24,
            }
        )

    # 14 printers (plus INV-099 makes 15)
    pr_models = [
        ("Lazer printer", "HP", "LaserJet Pro M404dn", 4200000, 2900000),
        ("Ko‘p funksiyali qurilma", "Canon", "i-SENSYS MF264dw", 5100000, 3600000),
        ("Lazer printer", "Brother", "HL-L2350DW", 3400000, 2200000),
    ]
    for i in range(14):
        typ, mfg, mdl, cost, res = pr_models[i % len(pr_models)]
        pool.append(
            {
                "category": "Printer",
                "type": typ,
                "name": f"{typ} {mfg} {mdl}",
                "manufacturer": mfg,
                "model": mdl,
                "serial_prefix": f"SN-PR-{2001 + i}",
                "cost_uzs": cost,
                "residual_uzs": res,
                "useful_months": 60,
                "warranty_months": 12,
            }
        )

    # 25 furniture
    furn_models = [
        ("Ofis stoli", "Local", "OFS-140", 1650000, 1150000),
        ("Ofis kreslosi", "Local", "KRS-ERG", 1100000, 750000),
        ("Hujjatlar shkafi", "Local", "SHK-180", 2400000, 1700000),
        ("O‘quv partasi", "Local", "PRT-2X", 950000, 650000),
    ]
    for i in range(25):
        typ, mfg, mdl, cost, res = furn_models[i % len(furn_models)]
        pool.append(
            {
                "category": "Mebel",
                "type": typ,
                "name": f"{typ} ({mdl})",
                "manufacturer": mfg,
                "model": mdl,
                "serial_prefix": None,
                "cost_uzs": cost,
                "residual_uzs": res,
                "useful_months": 84,
                "warranty_months": 12,
            }
        )

    # 9 network (plus INV-100 makes 10)
    net_models = [
        ("Kommutator", "Cisco", "CBS250-24T", 6800000, 4900000),
        ("Wi-Fi kirish nuqtasi", "Ubiquiti", "UniFi U6 Pro", 2600000, 1950000),
        ("Marshrutizator", "MikroTik", "RB4011iGS+", 3900000, 2900000),
    ]
    for i in range(9):
        typ, mfg, mdl, cost, res = net_models[i % len(net_models)]
        pool.append(
            {
                "category": "Tarmoq",
                "type": typ,
                "name": f"{typ} {mfg} {mdl}",
                "manufacturer": mfg,
                "model": mdl,
                "serial_prefix": f"SN-NW-{3001 + i}",
                "cost_uzs": cost,
                "residual_uzs": res,
                "useful_months": 72,
                "warranty_months": 24,
            }
        )

    # 10 other
    other_models = [
        ("Proyektor", "Epson", "EB-X49", 7200000, 5100000),
        ("Uzluksiz quvvat manbai (UPS)", "APC", "Back-UPS 1200VA", 2200000, 1450000),
        ("Konditsioner", "Artel", "ART-12HD", 5400000, 3900000),
    ]
    for i in range(10):
        typ, mfg, mdl, cost, res = other_models[i % len(other_models)]
        pool.append(
            {
                "category": "Boshqa",
                "type": typ,
                "name": f"{typ} {mfg} {mdl}",
                "manufacturer": mfg,
                "model": mdl,
                "serial_prefix": f"SN-OT-{4001 + i}",
                "cost_uzs": cost,
                "residual_uzs": res,
                "useful_months": 60,
                "warranty_months": 12,
            }
        )

    assert len(pool) == 97

    # Interleave modestly for visual variety while preserving INV-001..INV-097
    pool.append(
        {
            "category": "Kompyuter",
            "type": "Noutbuk",
            "name": "Noutbuk HP ProBook 450 G10",
            "manufacturer": "HP",
            "model": "ProBook 450 G10",
            "serial_prefix": "SN-HP-2026-098",
            "cost_uzs": 10990000,
            "residual_uzs": 9400000,
            "useful_months": 60,
            "warranty_months": 24,
            "fixed_location_id": 3,
            "fixed_responsible_idx": 2,  # Rahimov Bekzod
            "fixed_condition": "WORKING",
            "fixed_funding": "STATE_BUDGET",
            "fixed_purchase_date": "2025-02-13",
            "fixed_lot_no": "252010084177422",
            "note": "Demo skanerlash uchun oldindan yorliqlangan noutbuk (305-xona).",
        }
    )
    pool.append(
        {
            "category": "Printer",
            "type": "Ko‘p funksiyali qurilma",
            "name": "MFP Canon i-SENSYS MF264dw",
            "manufacturer": "Canon",
            "model": "i-SENSYS MF264dw",
            "serial_prefix": "SN-CN-2025-099",
            "cost_uzs": 5100000,
            "residual_uzs": 3950000,
            "useful_months": 60,
            "warranty_months": 12,
            "fixed_location_id": 1,  # 101-xona Buxgalteriya
            "fixed_responsible_idx": 1,  # Karimova Dilnoza
            "fixed_condition": "NEEDS_REPAIR",
            "fixed_funding": "OFF_BUDGET",
            "fixed_purchase_date": "2024-06-18",
            "note": "Karton qog‘oz tortuvchi rolikni tekshirish talab etiladi.",
        }
    )
    pool.append(
        {
            "category": "Tarmoq",
            "type": "Kommutator",
            "name": "Kommutator Cisco CBS250-24T",
            "manufacturer": "Cisco",
            "model": "CBS250-24T",
            "serial_prefix": "SN-CS-2025-100",
            "cost_uzs": 6800000,
            "residual_uzs": 5400000,
            "useful_months": 72,
            "warranty_months": 24,
            "fixed_location_id": 8,  # 105-xona Ilmiy laboratoriya
            "fixed_responsible_idx": 4,  # Toshmatov Javohir (different from INV-099!)
            "fixed_condition": "WORKING",
            "fixed_funding": "GRANT",
            "fixed_purchase_date": "2024-11-04",
            "note": "Server javonidagi zaxira kommutator.",
        }
    )
    assert len(pool) == 100
    return pool


def _export_demo_assets_csv(db: Session) -> None:
    csv_path = DATA_DIR / "demo_assets.csv"
    csv_path.parent.mkdir(parents=True, exist_ok=True)
    assets = db.execute(select(Asset).order_by(Asset.inventory_no.asc())).scalars().all()
    cats = {c.id: c.name for c in db.execute(select(Category)).scalars().all()}
    locs = {l.id: l for l in db.execute(select(Location)).scalars().all()}
    emps = {e.id: e.full_name for e in db.execute(select(Employee)).scalars().all()}
    with csv_path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(
            [
                "inventory_no",
                "name",
                "category",
                "type",
                "serial_no",
                "building",
                "department",
                "room",
                "responsible",
                "condition",
                "purchase_date",
                "cost_uzs",
                "residual_uzs",
                "funding",
                "assigned_on",
            ]
        )
        for a in assets:
            loc = locs[a.location_id]
            writer.writerow(
                [
                    a.inventory_no,
                    a.name,
                    cats[a.category_id],
                    a.type,
                    a.serial_no or "",
                    loc.building,
                    loc.department,
                    loc.room,
                    emps[a.responsible_id],
                    condition_label(a.condition),
                    a.purchase_date or "",
                    a.cost_uzs if a.cost_uzs is not None else "",
                    a.residual_uzs if a.residual_uzs is not None else "",
                    a.funding or "",
                    a.assigned_on,
                ]
            )


def seed_database(db: Session) -> dict:
    # 1. Categories
    cat_map: dict[str, Category] = {}
    for cname in CATEGORIES_DATA:
        c = Category(name=cname)
        db.add(c)
        db.flush()
        cat_map[cname] = c

    # 2. Locations (IDs 1..10 guaranteed in empty DB)
    locations: list[Location] = []
    for org, bldg, floor, dept, room in LOCATIONS_DATA:
        loc = Location(organization=org, building=bldg, floor=floor, department=dept, room=room)
        db.add(loc)
        db.flush()
        locations.append(loc)

    # 3. Employees (12 fictitious employees)
    employees: list[Employee] = []
    for full_name, position, dept in EMPLOYEES_DATA:
        emp = Employee(full_name=full_name, position=position, department=dept)
        db.add(emp)
        db.flush()
        employees.append(emp)

    # 4. Open Data Purchases (2 official lots from CSV)
    lot_map: dict[str, OpenDataPurchase] = {}
    for pr in _load_public_procurement_rows():
        lot = OpenDataPurchase(**pr)
        db.add(lot)
        db.flush()
        lot_map[lot.lot_no] = lot

    # 5. 100 Assets (INV-001..INV-100)
    funding_cycle = ["STATE_BUDGET", "OFF_BUDGET", "GRANT", "SPONSORSHIP", "OTHER"]
    years_cycle = ["2021", "2022", "2023", "2024", "2025"]
    condition_cycle = ["WORKING"] * 12 + ["NEW"] * 3 + ["NEEDS_REPAIR"] * 2 + ["IN_REPAIR", "UNUSABLE"]

    specs = _build_asset_specs()
    assets: list[Asset] = []
    for idx, sp in enumerate(specs, start=1):
        inv_no = f"INV-{idx:03d}"
        aid = _det_uuid(inv_no)
        loc_id = sp.get("fixed_location_id") or locations[(idx - 1) % len(locations)].id
        resp_emp = employees[sp["fixed_responsible_idx"]] if "fixed_responsible_idx" in sp else employees[(idx - 1) % len(employees)]
        user_emp = employees[idx % len(employees)] if sp["category"] in ("Kompyuter", "Printer") else None
        yr = years_cycle[(idx - 1) % len(years_cycle)]
        mo = ((idx - 1) % 12) + 1
        dy = ((idx * 3) % 27) + 1
        purchase_date = sp.get("fixed_purchase_date") or f"{yr}-{mo:02d}-{dy:02d}"
        assigned_on = purchase_date
        funding = sp.get("fixed_funding") or funding_cycle[(idx - 1) % len(funding_cycle)]
        cond = sp.get("fixed_condition") or condition_cycle[(idx - 1) % len(condition_cycle)]
        created_at = f"{purchase_date}T09:00:00Z"

        # Link demo laptops conditionally to open data lots (1 to lot 1, 2 to lot 2 -> tests T13!)
        purchase_id = None
        if sp.get("fixed_lot_no"):
            purchase_id = lot_map[sp["fixed_lot_no"]].id
        elif idx == 1:
            purchase_id = lot_map["252010084152351"].id
        elif idx == 2:
            purchase_id = lot_map["252010084177422"].id

        # Leave 2 items with NULL residual_uzs to demonstrate safe unknown handling (T10)
        cost_uzs = sp["cost_uzs"]
        residual_uzs = None if idx in (50, 75) else sp["residual_uzs"]

        asset = Asset(
            id=aid,
            inventory_no=inv_no,
            name=sp["name"],
            type=sp["type"],
            category_id=cat_map[sp["category"]].id,
            manufacturer=sp["manufacturer"],
            model=sp["model"],
            serial_no=sp["serial_prefix"],
            condition=cond,
            image_path=None,
            purchase_date=purchase_date,
            cost_uzs=cost_uzs,
            residual_uzs=residual_uzs,
            funding=funding,
            contract_no=f"SH-{yr}-{idx:03d}",
            purchase_id=purchase_id,
            useful_months=sp["useful_months"],
            warranty_months=sp["warranty_months"],
            location_id=loc_id,
            responsible_id=resp_emp.id,
            user_employee_id=user_emp.id if user_emp else None,
            assigned_on=assigned_on,
            note=sp.get("note"),
            created_at=created_at,
            updated_at=created_at,
        )
        db.add(asset)
        db.flush()
        db.add(
            AssetHistory(
                asset_id=asset.id,
                session_id=None,
                action="CREATED",
                before_json=None,
                after_json=json.dumps(
                    {
                        "inventory_no": asset.inventory_no,
                        "name": asset.name,
                        "location_id": asset.location_id,
                        "responsible_id": asset.responsible_id,
                    },
                    ensure_ascii=False,
                ),
                reason="Boshlang‘ich demo reyestriga kiritildi",
                created_at=created_at,
            )
        )
        assets.append(asset)

    # Eager load relationships for snapshots
    db.flush()
    for a in assets:
        _ = (a.category, a.location, a.responsible)

    # 6. Historical CLOSED session (shows MISPLACED and MISSING examples)
    hist_session = InventorySession(
        name="2025-yil yakuniy inventarizatsiya",
        scope_json=json.dumps({"type": "all"}, ensure_ascii=False),
        state="CLOSED",
        started_at="2025-12-01T05:00:00Z",
        closed_at="2025-12-12T13:00:00Z",
        note="O‘tgan yilgi yopilgan nazorat sessiyasi (namuna).",
    )
    db.add(hist_session)
    db.flush()

    for idx, a in enumerate(assets[:30], start=1):
        snap = asset_to_snapshot(a)
        st = "VERIFIED"
        obs_loc = a.location_id
        note = "Joyida tasdiqlangan"
        if idx == 12:
            st = "MISPLACED"
            obs_loc = locations[3].id
            note = "306-xonada vaqtincha foydalanilayotgani qayd etildi."
        elif idx == 27:
            st = "MISSING"
            obs_loc = None
            note = "Komissiya ko‘rigida topilmadi, qo‘shimcha tekshiruvdan so‘ng tasdiqlandi."
        db.add(
            InventoryItem(
                session_id=hist_session.id,
                asset_id=a.id,
                snapshot_json=json.dumps(snap, ensure_ascii=False),
                expected_location_id=a.location_id,
                observed_location_id=obs_loc,
                responsible_id=a.responsible_id,
                residual_uzs=a.residual_uzs,
                status=st,
                observed_condition=a.condition,
                checked_at="2025-12-10T10:00:00Z",
                note=note,
            )
        )

    # 7. Active OPEN session: INV-001..INV-097 VERIFIED, INV-098..INV-100 UNVERIFIED
    active_session = InventorySession(
        name="2026-yil joriy inventarizatsiya",
        scope_json=json.dumps({"type": "all"}, ensure_ascii=False),
        state="OPEN",
        started_at="2026-12-18T05:00:00Z",
        closed_at=None,
        note="Barcha 100 ta jihoz qamrovga olingan joriy demo sessiya.",
    )
    db.add(active_session)
    db.flush()

    for idx, a in enumerate(assets, start=1):
        snap = asset_to_snapshot(a)
        is_verified = idx <= 97
        checked_at = f"2026-12-19T{(8 + (idx % 9)):02d}:{(idx % 55):02d}:00Z" if is_verified else None
        db.add(
            InventoryItem(
                session_id=active_session.id,
                asset_id=a.id,
                snapshot_json=json.dumps(snap, ensure_ascii=False),
                expected_location_id=a.location_id,
                observed_location_id=a.location_id if is_verified else None,
                responsible_id=a.responsible_id,
                residual_uzs=a.residual_uzs,
                status="VERIFIED" if is_verified else "UNVERIFIED",
                observed_condition=a.condition if is_verified else None,
                checked_at=checked_at,
                note=None,
            )
        )
        if is_verified:
            db.add(
                InventoryScan(
                    request_id=str(uuid.uuid5(DEMO_NAMESPACE, f"scan-{active_session.id}-{a.inventory_no}")),
                    session_id=active_session.id,
                    asset_id=a.id,
                    raw_code=build_qr_payload(a.id),
                    method="camera" if idx % 3 != 0 else "manual",
                    observed_location_id=a.location_id,
                    result="VERIFIED",
                    scanned_at=checked_at,
                    note="Boshlang‘ich demo tekshiruvi",
                )
            )
            if idx >= 93:
                db.add(
                    AssetHistory(
                        asset_id=a.id,
                        session_id=active_session.id,
                        action="SCAN_VERIFIED",
                        before_json=json.dumps({"status": "UNVERIFIED"}, ensure_ascii=False),
                        after_json=json.dumps(
                            {"status": "VERIFIED", "observed_location_id": a.location_id},
                            ensure_ascii=False,
                        ),
                        reason="Joriy inventarizatsiya davomida joyida tasdiqlandi",
                        created_at=checked_at,
                    )
                )

    # Mark DB explicitly as demo database via PRAGMA user_version (keeps exact 9 core tables)
    db.execute(text(f"PRAGMA user_version = {DEMO_DB_USER_VERSION}"))
    db.commit()

    # Export demo CSV & pre-generate INV-098 QR files (plus INV-099/100 for backup convenience)
    _export_demo_assets_csv(db)
    for inv in ("INV-098", "INV-099", "INV-100"):
        target = db.execute(select(Asset).where(Asset.inventory_no == inv)).scalars().first()
        if target:
            save_demo_qr_files(DEMO_QR_DIR, target.id, target.inventory_no, target.name, DEMO_ORG_NAME)

    return {
        "assets": len(assets),
        "categories": len(cat_map),
        "locations": len(locations),
        "employees": len(employees),
        "purchases": len(lot_map),
        "sessions": 2,
        "inv_098_uuid": INV_098_UUID,
    }


def ensure_seeded_once(target_engine=None) -> bool:
    eng = target_engine or engine
    init_db(eng)
    with Session(eng) as db:
        count = db.execute(select(func.count(Asset.id))).scalar() or 0
        if count > 0:
            return False
        seed_database(db)
        return True


def reset_demo_database(force: bool = False) -> dict:
    db_path = get_db_path()
    if db_path.exists() and not force:
        with SessionLocal() as db:
            asset_cnt = db.execute(select(func.count(Asset.id))).scalar() or 0
            if asset_cnt > 0 and not is_demo_database(db):
                raise RuntimeError(
                    "Xavfsizlik cheklovi: bu baza demo belgili emas. Qayta tiklash rad etildi."
                )
    engine.dispose()
    for suffix in ("", "-wal", "-shm"):
        p = Path(str(db_path) + suffix)
        if p.exists():
            p.unlink()
    init_db(engine)
    with SessionLocal() as db:
        result = seed_database(db)
    return result


def main():
    parser = argparse.ArgumentParser(description="AssetGuard AI demo ma’lumotlar bazasini yaratish/tiklash")
    parser.add_argument("--reset", action="store_true", help="Demo belgili bazani qayta tiklash (97/100)")
    args = parser.parse_args()

    if args.reset:
        res = reset_demo_database()
        print(f"Demo baza qayta tiklandi: {res}")
    else:
        created = ensure_seeded_once()
        if created:
            print("Demo baza birinchi marta yaratildi va to‘ldirildi.")
        else:
            print("Baza allaqachon mavjud. Mavjud ma’lumotlar saqlanib qoldi.")


if __name__ == "__main__":
    main()
