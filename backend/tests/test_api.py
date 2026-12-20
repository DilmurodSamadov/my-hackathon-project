from __future__ import annotations

import io
import os
import sys
import uuid
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from openpyxl import load_workbook
from sqlalchemy import func, select

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import database
from app.database import init_db, make_engine
from app.main import app
from app.models import Asset, InventoryItem, InventorySession
from seed import INV_098_UUID, ensure_seeded_once, seed_database
from sqlalchemy.orm import sessionmaker


@pytest.fixture()
def client(tmp_path: Path, monkeypatch):
    test_db = tmp_path / "test_assetguard.db"
    monkeypatch.setenv("ASSETGUARD_DB_PATH", str(test_db))
    eng = make_engine(test_db)
    TestSession = sessionmaker(bind=eng, autoflush=False, autocommit=False, expire_on_commit=False, future=True)

    monkeypatch.setattr(database, "engine", eng)
    monkeypatch.setattr(database, "SessionLocal", TestSession)
    init_db(eng)
    with TestSession() as db:
        seed_database(db)

    def _override_get_db():
        db = TestSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[database.get_db] = _override_get_db
    with TestClient(app) as tc:
        yield tc, eng, TestSession
    app.dependency_overrides.clear()
    eng.dispose()


def _get_active_session_id(tc: TestClient) -> int:
    resp = tc.get("/api/v1/sessions")
    assert resp.status_code == 200
    sessions = resp.json()["items"]
    active = next(s for s in sessions if s["state"] == "OPEN")
    return active["id"]


def test_t01_seed_once_and_preserves_data(client):
    tc, eng, TestSession = client
    dash = tc.get("/api/v1/dashboard").json()
    assert dash["registry"]["total_assets"] == 100
    assert dash["session"]["expected"] == 100
    assert dash["session"]["seen"] == 97
    assert dash["session"]["unverified"] == 3

    # Calling ensure_seeded_once again must NOT reset or duplicate rows
    created = ensure_seeded_once(eng)
    assert created is False
    with TestSession() as db:
        assert db.execute(select(func.count(Asset.id))).scalar() == 100


def test_t02_t03_create_asset_qr_and_duplicate_inv(client):
    tc, _, _ = client
    lookups = tc.get("/api/v1/lookups").json()
    comp_cat = next(c for c in lookups["categories"] if c["name"] == "Kompyuter")
    loc = lookups["locations"][0]
    emp = lookups["employees"][0]

    payload = {
        "name": "Noutbuk Dell Latitude 5440",
        "category_id": comp_cat["id"],
        "type": "Noutbuk",
        "serial_no": "SN-TEST-101",
        "inventory_no": "INV-101",
        "condition": "WORKING",
        "cost_uzs": 12000000,
        "residual_uzs": 12000000,
        "funding": "STATE_BUDGET",
        "location_id": loc["id"],
        "responsible_id": emp["id"],
        "assigned_on": "2026-12-20",
    }
    r1 = tc.post("/api/v1/assets", json=payload)
    assert r1.status_code == 201
    created = r1.json()
    assert created["inventory_no"] == "INV-101"
    assert created["qr_payload"] == f"AG:{created['id']}"

    # T02: repeated QR returns same PNG bytes & same asset
    qr1 = tc.get(f"/api/v1/assets/{created['id']}/qr?format=png")
    qr2 = tc.get(f"/api/v1/assets/{created['id']}/qr?format=png")
    assert qr1.status_code == 200 and qr1.content == qr2.content

    # Label PNG & PDF work offline
    qr_label = tc.get(f"/api/v1/assets/{created['id']}/qr?format=label")
    qr_pdf = tc.get(f"/api/v1/assets/{created['id']}/qr?format=pdf")
    assert qr_label.status_code == 200 and qr_label.headers["content-type"] == "image/png"
    assert qr_pdf.status_code == 200 and qr_pdf.content.startswith(b"%PDF")

    # T03: duplicate inventory_no returns 409
    r_dup = tc.post("/api/v1/assets", json=payload)
    assert r_dup.status_code == 409
    assert r_dup.json()["code"] == "DUPLICATE_INVENTORY_NO"
    assert r_dup.json()["field"] == "inventory_no"

    # Active session denominator MUST stay 100 while registry is 101!
    dash = tc.get("/api/v1/dashboard").json()
    assert dash["registry"]["total_assets"] == 101
    assert dash["session"]["expected"] == 100


def test_t04_reassign_keeps_history_and_snapshot_immutable(client):
    tc, _, TestSession = client
    sid = _get_active_session_id(tc)
    asset = tc.get(f"/api/v1/assets/{INV_098_UUID}").json()
    old_loc = asset["location_id"]
    new_loc = 1 if old_loc != 1 else 2

    upd = tc.patch(
        f"/api/v1/assets/{INV_098_UUID}",
        json={"location_id": new_loc, "reason": "Test ko‘chirish"},
    )
    assert upd.status_code == 200
    assert upd.json()["location_id"] == new_loc

    hist = tc.get(f"/api/v1/assets/{INV_098_UUID}/history").json()["items"]
    assert hist[0]["action"] == "REASSIGNED"
    assert hist[0]["before"]["location_id"] == old_loc
    assert hist[0]["after"]["location_id"] == new_loc

    # Snapshot in active session must NOT have changed!
    with TestSession() as db:
        item = db.execute(
            select(InventoryItem).where(
                InventoryItem.session_id == sid,
                InventoryItem.asset_id == INV_098_UUID,
            )
        ).scalar_one()
        assert item.expected_location_id == old_loc


def test_t05_t06_t07_resolve_scan_misplaced_and_extra(client):
    tc, _, _ = client
    sid = _get_active_session_id(tc)

    # T05: resolve does NOT change count (97 -> 97)
    res = tc.post(
        f"/api/v1/sessions/{sid}/resolve",
        json={"raw_code": f"AG:{INV_098_UUID}", "observed_location_id": 3},
    )
    assert res.status_code == 200
    assert res.json()["in_scope"] is True
    assert tc.get(f"/api/v1/sessions/{sid}").json()["seen"] == 97

    # Confirm scan INV-098 in room 3 -> 98/100
    req_id = str(uuid.uuid4())
    sc = tc.post(
        f"/api/v1/sessions/{sid}/scan",
        json={
            "request_id": req_id,
            "method": "camera",
            "raw_code": f"AG:{INV_098_UUID}",
            "observed_location_id": 3,
            "condition": "WORKING",
            "confirmed": True,
        },
    )
    assert sc.status_code == 200
    body = sc.json()
    assert body["status"] == "VERIFIED"
    assert body["duplicate"] is False
    assert body["expected"] == 100
    assert body["seen"] == 98
    assert body["unverified"] == 2
    assert body["progress_pct"] == 98

    # Duplicate scan stays 98
    sc_dup = tc.post(
        f"/api/v1/sessions/{sid}/scan",
        json={
            "request_id": str(uuid.uuid4()),
            "method": "camera",
            "raw_code": f"AG:{INV_098_UUID}",
            "observed_location_id": 3,
            "confirmed": True,
        },
    )
    assert sc_dup.json()["duplicate"] is True
    assert sc_dup.json()["seen"] == 98

    # Idempotent replay with same request_id
    sc_replay = tc.post(
        f"/api/v1/sessions/{sid}/scan",
        json={
            "request_id": req_id,
            "method": "camera",
            "raw_code": f"AG:{INV_098_UUID}",
            "observed_location_id": 3,
            "confirmed": True,
        },
    )
    assert sc_replay.json()["idempotent_replay"] is True
    assert sc_replay.json()["seen"] == 98

    # T06: INV-099 scanned in wrong room -> MISPLACED, expected/observed saved, registry unchanged
    inv99 = tc.get("/api/v1/assets?q=INV-099").json()["items"][0]
    wrong_room = 5 if inv99["location_id"] != 5 else 6
    sc99 = tc.post(
        f"/api/v1/sessions/{sid}/scan",
        json={
            "request_id": str(uuid.uuid4()),
            "method": "manual",
            "raw_code": "INV-099",
            "observed_location_id": wrong_room,
            "confirmed": True,
        },
    )
    assert sc99.json()["status"] == "MISPLACED"
    assert sc99.json()["seen"] == 99
    inv99_after = tc.get(f"/api/v1/assets/{inv99['id']}").json()
    assert inv99_after["location_id"] == inv99["location_id"]

    # T07: unknown code -> EXTRA, does not change expected/seen, deduped on repeated scan
    bad_fmt = tc.post(
        f"/api/v1/sessions/{sid}/resolve",
        json={"raw_code": "AG:not-a-uuid"},
    )
    assert bad_fmt.json()["match_type"] == "INVALID_FORMAT"

    unk_res = tc.post(
        f"/api/v1/sessions/{sid}/resolve",
        json={"raw_code": "AG:11111111-1111-4111-8111-111111111111"},
    )
    assert unk_res.json()["match_type"] == "UNKNOWN_CODE"

    ex1 = tc.post(
        f"/api/v1/sessions/{sid}/scan",
        json={
            "request_id": str(uuid.uuid4()),
            "method": "manual",
            "raw_code": "UNKNOWN-ITEM-9",
            "confirmed": True,
        },
    ).json()
    assert ex1["status"] == "EXTRA"
    assert ex1["expected"] == 100
    assert ex1["seen"] == 99
    assert ex1["extra"] == 1

    ex2 = tc.post(
        f"/api/v1/sessions/{sid}/scan",
        json={
            "request_id": str(uuid.uuid4()),
            "method": "manual",
            "raw_code": "UNKNOWN-ITEM-9",
            "confirmed": True,
        },
    ).json()
    assert ex2["extra"] == 1


def test_t08_t09_manual_missing_and_close_guard(client):
    tc, _, _ = client
    sid = _get_active_session_id(tc)
    disc = tc.get(f"/api/v1/sessions/{sid}/discrepancies").json()["items"]
    inv100 = next(x for x in disc if x["inventory_no"] == "INV-100")

    # Cannot jump directly UNVERIFIED -> MISSING without UNDER_REVIEW
    bad = tc.patch(
        f"/api/v1/sessions/{sid}/items/{inv100['id']}",
        json={"status": "MISSING", "confirmed": True, "reason": "Test"},
    )
    assert bad.status_code == 409

    # Move to UNDER_REVIEW first
    r_rev = tc.patch(
        f"/api/v1/sessions/{sid}/items/{inv100['id']}",
        json={"status": "UNDER_REVIEW", "reason": "Xonada ko‘rinmadi"},
    )
    assert r_rev.status_code == 200

    # T09: MISSING without reason rejected
    no_reason = tc.patch(
        f"/api/v1/sessions/{sid}/items/{inv100['id']}",
        json={"status": "MISSING", "confirmed": True, "reason": ""},
    )
    assert no_reason.status_code == 422

    # MISSING confirmed with reason succeeds and adds snapshot residual_uzs
    ok_miss = tc.patch(
        f"/api/v1/sessions/{sid}/items/{inv100['id']}",
        json={"status": "MISSING", "confirmed": True, "reason": "Komissiya tasdiqladi"},
    )
    assert ok_miss.status_code == 200
    assert ok_miss.json()["metrics"]["missing"] == 1
    assert ok_miss.json()["metrics"]["known_missing_uzs"] == inv100["residual_uzs"]

    # T08: Closing with unverified items requires confirm_unverified
    close_block = tc.post(f"/api/v1/sessions/{sid}/close", json={"confirm_unverified": False})
    assert close_block.status_code == 409

    close_ok = tc.post(f"/api/v1/sessions/{sid}/close", json={"confirm_unverified": True})
    assert close_ok.status_code == 200
    assert close_ok.json()["metrics"]["missing"] == 1  # Unverified NOT turned into missing!
    assert close_ok.json()["metrics"]["unverified"] == 2

    # Writing to CLOSED session rejected
    write_closed = tc.post(
        f"/api/v1/sessions/{sid}/scan",
        json={
            "request_id": str(uuid.uuid4()),
            "method": "manual",
            "raw_code": f"AG:{INV_098_UUID}",
            "confirmed": True,
        },
    )
    assert write_closed.status_code == 409


def test_t11_t12_t13_reports_purchases_and_statistical_fallback(client):
    tc, _, _ = client
    sid = _get_active_session_id(tc)

    # Scan INV-098 so unverified report has exactly 2 rows
    tc.post(
        f"/api/v1/sessions/{sid}/scan",
        json={
            "request_id": str(uuid.uuid4()),
            "method": "file",
            "raw_code": f"AG:{INV_098_UUID}",
            "observed_location_id": 3,
            "confirmed": True,
        },
    )

    # T12: preview vs XLSX rows match exactly (2 data rows!)
    preview = tc.get(f"/api/v1/reports?session_id={sid}&type=unverified&format=preview").json()
    assert preview["row_count"] == 2
    assert preview["is_preliminary"] is True

    xlsx_resp = tc.get(f"/api/v1/reports?session_id={sid}&type=unverified&format=xlsx")
    assert xlsx_resp.status_code == 200
    wb = load_workbook(io.BytesIO(xlsx_resp.content))
    ws = wb.active
    found_invs = [ws.cell(row=r, column=1).value for r in range(1, ws.max_row + 1)]
    assert "INV-099" in found_invs
    assert "INV-100" in found_invs
    assert "INV-098" not in found_invs

    # CSV and PDF also succeed with Uzbek text
    csv_resp = tc.get(f"/api/v1/reports?session_id={sid}&type=unverified&format=csv")
    assert csv_resp.status_code == 200
    assert "INV-099" in csv_resp.content.decode("utf-8-sig")

    pdf_resp = tc.get(f"/api/v1/reports?session_id={sid}&type=unverified&format=pdf")
    assert pdf_resp.status_code == 200
    assert pdf_resp.content.startswith(b"%PDF")

    # T13: Open data purchases total NEVER double-counted even with 2 assets linked to lot 2
    purchases = tc.get("/api/v1/purchases").json()
    assert purchases["totals"]["initial_uzs"] == 35000000
    assert purchases["totals"]["paid_uzs"] == 17980000
    assert purchases["totals"]["difference_uzs"] == 17020000
    lot2 = next(p for p in purchases["items"] if p["lot_no"] == "252010084177422")
    assert lot2["linked_assets_count"] == 2

    # T11: AI analysis without key gracefully falls back to Statistik xulosa
    analysis = tc.post("/api/v1/analysis", json={"mode": "ai", "session_id": sid}).json()
    assert analysis["mode"] == "statistics"
    assert analysis["fallback_used"] is True
    assert "98" in analysis["summary"]
    assert "2" in analysis["summary"]


def test_excel_import_preview_and_validation(client):
    tc, _, _ = client
    csv_content = (
        "inventory_no,name,category,room,responsible,condition,cost_uzs\n"
        "INV-201,Yangi monitor Dell,Kompyuter,305-xona,Rahimov Bekzod,Ishlaydi,2500000\n"
        "INV-001,Takroriy kod,Kompyuter,305-xona,Rahimov Bekzod,Ishlaydi,1000000\n"
    ).encode("utf-8")

    r_prev = tc.post(
        "/api/v1/assets/import?preview=true",
        files={"file": ("test.csv", csv_content, "text/csv")},
    )
    assert r_prev.status_code == 200
    data = r_prev.json()
    assert data["valid_count"] == 1
    assert data["error_count"] == 1
    assert data["imported_count"] == 0
    assert data["errors"][0]["row"] == 3

    # Valid-only import writes cleanly
    valid_csv = (
        "inventory_no,name,category,room,responsible,condition,cost_uzs\n"
        "INV-201,Yangi monitor Dell,Kompyuter,305-xona,Rahimov Bekzod,Ishlaydi,2500000\n"
    ).encode("utf-8")
    r_imp = tc.post(
        "/api/v1/assets/import?preview=false",
        files={"file": ("valid.csv", valid_csv, "text/csv")},
    )
    assert r_imp.status_code == 200
    assert r_imp.json()["imported_count"] == 1
