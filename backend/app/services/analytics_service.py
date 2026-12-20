from __future__ import annotations

from collections import defaultdict
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from ..constants import (
    CONDITION_LABELS,
    FUNDING_LABELS,
    condition_label,
    funding_label,
    status_label,
)
from ..models import (
    Asset,
    AssetHistory,
    Category,
    InventoryItem,
    InventorySession,
    Location,
    OpenDataPurchase,
)
from .inventory_service import compute_session_metrics, format_location, get_active_session


def get_dashboard_data(db: Session, session_id: int | None = None) -> dict[str, Any]:
    assets = (
        db.execute(
            select(Asset).options(
                joinedload(Asset.category),
                joinedload(Asset.location),
                joinedload(Asset.responsible),
            )
        )
        .scalars()
        .all()
    )

    total_assets = len(assets)
    total_residual_uzs = sum(a.residual_uzs for a in assets if a.residual_uzs is not None)
    unknown_residual_count = sum(1 for a in assets if a.residual_uzs is None)
    needs_repair_count = sum(1 for a in assets if a.condition in ("NEEDS_REPAIR", "IN_REPAIR"))

    # Categories breakdown
    cat_counts: dict[str, int] = defaultdict(int)
    dept_values: dict[str, int] = defaultdict(int)
    cond_counts: dict[str, int] = defaultdict(int)
    for a in assets:
        cat_counts[a.category.name if a.category else "Boshqa"] += 1
        if a.location:
            dept_values[a.location.department] += a.residual_uzs or 0
        cond_counts[a.condition] += 1

    # Session selection
    target_session = None
    if session_id is not None:
        target_session = db.get(InventorySession, session_id)
    if target_session is None:
        target_session = get_active_session(db)
    if target_session is None:
        target_session = (
            db.execute(select(InventorySession).order_by(InventorySession.id.desc()).limit(1))
            .scalars()
            .first()
        )

    session_block = None
    attention_items: list[dict[str, Any]] = []
    if target_session:
        metrics = compute_session_metrics(db, target_session.id)
        session_block = {
            "id": target_session.id,
            "name": target_session.name,
            "state": target_session.state,
            "started_at": target_session.started_at,
            "closed_at": target_session.closed_at,
            **metrics,
        }
        att_rows = (
            db.execute(
                select(InventoryItem)
                .options(
                    joinedload(InventoryItem.asset),
                    joinedload(InventoryItem.expected_location),
                    joinedload(InventoryItem.responsible),
                )
                .where(
                    InventoryItem.session_id == target_session.id,
                    InventoryItem.status.in_(["UNVERIFIED", "MISPLACED", "UNDER_REVIEW", "MISSING"]),
                )
                .order_by(InventoryItem.status.asc(), InventoryItem.id.asc())
                .limit(8)
            )
            .scalars()
            .all()
        )
        for it in att_rows:
            attention_items.append(
                {
                    "item_id": it.id,
                    "asset_id": it.asset_id,
                    "inventory_no": it.asset.inventory_no if it.asset else "",
                    "name": it.asset.name if it.asset else "",
                    "expected_location_label": format_location(it.expected_location),
                    "department": it.expected_location.department if it.expected_location else "",
                    "responsible_name": it.responsible.full_name if it.responsible else "",
                    "status": it.status,
                    "status_label": status_label(it.status),
                    "residual_uzs": it.residual_uzs,
                }
            )

    # Recent history
    recent_hist = (
        db.execute(
            select(AssetHistory, Asset.inventory_no, Asset.name)
            .join(Asset, Asset.id == AssetHistory.asset_id)
            .order_by(AssetHistory.created_at.desc(), AssetHistory.id.desc())
            .limit(8)
        )
        .all()
    )
    recent_actions = [
        {
            "id": h.id,
            "asset_id": h.asset_id,
            "inventory_no": inv_no,
            "asset_name": a_name,
            "action": h.action,
            "reason": h.reason or "",
            "created_at": h.created_at,
            "actor": "Demo operator",
        }
        for h, inv_no, a_name in recent_hist
    ]

    preferred_cats = ["Kompyuter", "Printer", "Mebel", "Tarmoq", "Boshqa"]
    categories_chart = [
        {"name": name, "count": cat_counts[name]}
        for name in preferred_cats
        if cat_counts.get(name, 0) > 0
    ]
    for k, v in sorted(cat_counts.items()):
        if k not in preferred_cats:
            categories_chart.append({"name": k, "count": v})

    departments_chart = [
        {"name": dept, "residual_uzs": val}
        for dept, val in sorted(dept_values.items(), key=lambda x: -x[1])
    ]

    condition_chart = [
        {
            "code": code,
            "name": CONDITION_LABELS.get(code, code),
            "count": cond_counts[code],
        }
        for code in ("NEW", "WORKING", "NEEDS_REPAIR", "IN_REPAIR", "UNUSABLE")
        if cond_counts.get(code, 0) > 0
    ]

    return {
        "registry": {
            "total_assets": total_assets,
            "total_residual_uzs": total_residual_uzs,
            "unknown_residual_count": unknown_residual_count,
            "needs_repair_count": needs_repair_count,
        },
        "session": session_block,
        "categories": categories_chart,
        "departments": departments_chart,
        "conditions": condition_chart,
        "recent_actions": recent_actions,
        "attention_items": attention_items,
    }


def get_analytics_data(db: Session, session_id: int | None = None) -> dict[str, Any]:
    assets = (
        db.execute(
            select(Asset).options(
                joinedload(Asset.category),
                joinedload(Asset.location),
            )
        )
        .scalars()
        .all()
    )

    cat_counts: dict[str, int] = defaultdict(int)
    dept_residual: dict[str, int] = defaultdict(int)
    year_spend: dict[str, int] = defaultdict(int)
    cond_counts: dict[str, int] = defaultdict(int)
    funding_spend: dict[str, int] = defaultdict(int)
    unknown_cost_count = 0

    for a in assets:
        cat_counts[a.category.name if a.category else "Boshqa"] += 1
        if a.location:
            dept_residual[a.location.department] += a.residual_uzs or 0
        cond_counts[a.condition] += 1
        if a.purchase_date and len(a.purchase_date) >= 4:
            yr = a.purchase_date[:4]
            year_spend[yr] += a.cost_uzs or 0
        if a.cost_uzs is None:
            unknown_cost_count += 1
        fkey = a.funding or "UNKNOWN"
        funding_spend[fkey] += a.cost_uzs or 0

    target_session = None
    if session_id is not None:
        target_session = db.get(InventorySession, session_id)
    if target_session is None:
        target_session = get_active_session(db)
    if target_session is None:
        target_session = (
            db.execute(select(InventorySession).order_by(InventorySession.id.desc()).limit(1))
            .scalars()
            .first()
        )

    session_metrics = compute_session_metrics(db, target_session.id) if target_session else None
    missing_by_dept: dict[str, int] = defaultdict(int)
    if target_session:
        missing_items = (
            db.execute(
                select(InventoryItem)
                .options(joinedload(InventoryItem.expected_location))
                .where(
                    InventoryItem.session_id == target_session.id,
                    InventoryItem.status == "MISSING",
                )
            )
            .scalars()
            .all()
        )
        for mi in missing_items:
            dept = mi.expected_location.department if mi.expected_location else "Noma’lum"
            missing_by_dept[dept] += 1

    # Also compute historical closed session missing counts for display context
    purchases_summary = get_purchases_data(db)

    preferred_cats = ["Kompyuter", "Printer", "Mebel", "Tarmoq", "Boshqa"]
    by_category = [
        {"name": name, "count": cat_counts[name]}
        for name in preferred_cats
        if cat_counts.get(name, 0) > 0
    ]
    for k, v in sorted(cat_counts.items()):
        if k not in preferred_cats:
            by_category.append({"name": k, "count": v})

    by_department_value = [
        {"name": dept, "residual_uzs": val}
        for dept, val in sorted(dept_residual.items(), key=lambda x: -x[1])
    ]
    by_year = [
        {"year": yr, "cost_uzs": val}
        for yr, val in sorted(year_spend.items())
    ]
    by_condition = [
        {"code": c, "name": condition_label(c), "count": cnt}
        for c, cnt in sorted(cond_counts.items(), key=lambda x: -x[1])
    ]
    by_funding = [
        {
            "code": f,
            "name": funding_label(f) if f != "UNKNOWN" else "Ko‘rsatilmagan",
            "cost_uzs": val,
        }
        for f, val in sorted(funding_spend.items(), key=lambda x: -x[1])
    ]
    missing_dept_chart = [
        {"name": dept, "missing_count": cnt}
        for dept, cnt in sorted(missing_by_dept.items(), key=lambda x: -x[1])
    ]

    return {
        "total_assets": len(assets),
        "unknown_cost_count": unknown_cost_count,
        "session": (
            {
                "id": target_session.id,
                "name": target_session.name,
                "state": target_session.state,
                **session_metrics,
            }
            if target_session and session_metrics
            else None
        ),
        "by_category": by_category,
        "by_department_value": by_department_value,
        "by_year": by_year,
        "by_condition": by_condition,
        "by_funding": by_funding,
        "missing_by_department": missing_dept_chart,
        "purchases_summary": purchases_summary["totals"],
    }


def get_purchases_data(db: Session) -> dict[str, Any]:
    """Ochiq davlat xaridlari lotlari — bir lot bir necha aktivga bog‘lansa ham summa takror qo‘shilmaydi."""
    lots = (
        db.execute(select(OpenDataPurchase).order_by(OpenDataPurchase.contract_date.asc(), OpenDataPurchase.id.asc()))
        .scalars()
        .all()
    )
    link_counts = dict(
        db.execute(
            select(Asset.purchase_id, func.count(Asset.id))
            .where(Asset.purchase_id.is_not(None))
            .group_by(Asset.purchase_id)
        ).all()
    )
    items = []
    total_initial = 0
    total_paid = 0
    for lot in lots:
        # Each distinct lot row counted exactly ONCE (T13!)
        total_initial += int(lot.initial_uzs)
        total_paid += int(lot.paid_uzs)
        items.append(
            {
                "id": lot.id,
                "buyer_stir": lot.buyer_stir,
                "lot_no": lot.lot_no,
                "subject": lot.subject,
                "contract_date": lot.contract_date,
                "initial_uzs": int(lot.initial_uzs),
                "paid_uzs": int(lot.paid_uzs),
                "difference_uzs": int(lot.initial_uzs) - int(lot.paid_uzs),
                "funding": lot.funding,
                "source_url": lot.source_url,
                "linked_assets_count": int(link_counts.get(lot.id, 0)),
                "link_note": "Shartli bog‘lanish" if link_counts.get(lot.id, 0) > 0 else "Bog‘lanmagan",
            }
        )
    return {
        "items": items,
        "total": len(items),
        "totals": {
            "lot_count": len(items),
            "initial_uzs": total_initial,
            "paid_uzs": total_paid,
            "difference_uzs": total_initial - total_paid,
        },
        "disclaimer": (
            "Boshlang‘ich va amalga oshirilgan qiymat farqi platforma tejagan mablag‘ emas. "
            "Bir lot bir nechta aktivga bog‘lansa ham summa takroran qo‘shilmaydi. "
            "Demo tashkilot va rasmiy xaridor tenglashtirilmaydi."
        ),
    }
