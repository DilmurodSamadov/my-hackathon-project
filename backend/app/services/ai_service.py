from __future__ import annotations

import json
import os
from typing import Any

import httpx
from sqlalchemy.orm import Session

from ..constants import format_uzs
from .analytics_service import get_analytics_data


def _build_statistical_summary(metrics: dict[str, Any]) -> dict[str, str]:
    sess = metrics.get("session")
    total_assets = int(metrics.get("total_assets") or 0)
    if not sess or sess.get("expected", 0) == 0:
        return {
            "result": f"Reyestrda jami {total_assets} ta jihoz mavjud. Faol inventarizatsiya sessiyasi bo‘yicha ma’lumot yo‘q.",
            "review_items": "Tekshiriladigan sessiya tanlanmagan.",
            "next_action": "Yangi inventarizatsiya sessiyasini boshlang yoki mavjud sessiyani tanlang.",
        }

    exp = int(sess["expected"])
    seen = int(sess["seen"])
    unv = int(sess["unverified"])
    mis = int(sess["misplaced"])
    rev = int(sess["under_review"])
    miss = int(sess["missing"])
    extra = int(sess["extra"])
    pct = sess.get("progress_pct")
    pct_str = f"{pct}%" if pct is not None else "Ma’lumot yo‘q"
    known_miss = int(sess.get("known_missing_uzs") or 0)
    miss_unk = int(sess.get("missing_unknown") or 0)

    result = (
        f"«{sess['name']}» sessiyasida {exp} ta jihozdan {seen} tasi ko‘rildi "
        f"(jismoniy qamrov: {pct_str}). Umumiy reyestrda {total_assets} ta jihoz bor."
    )

    issues = []
    if unv > 0:
        issues.append(f"{unv} tasi hali tekshirilmagan")
    if mis > 0:
        issues.append(f"{mis} tasi boshqa xonada ko‘rilgan")
    if rev > 0:
        issues.append(f"{rev} tasi qo‘shimcha tekshiruvda")
    if miss > 0:
        miss_txt = f"{miss} tasi tasdiqlangan kamomad ({format_uzs(known_miss)})"
        if miss_unk > 0:
            miss_txt += f", shundan {miss_unk} tasining qoldiq qiymati noma’lum"
        issues.append(miss_txt)
    if extra > 0:
        issues.append(f"{extra} ta qamrovdan tashqari (EXTRA) qayd mavjud")

    review_items = "; ".join(issues) + "." if issues else "Hozircha nomuvofiqlik qayd etilmagan."

    if unv > 0:
        next_action = (
            "Tekshirilmagan jihozlarning oxirgi biriktirilgan xonasi va mas’ulini tekshiring, "
            "so‘ng zarurat bo‘lsa tekshirilmaganlar hisobotini eksport qiling."
        )
    elif mis > 0 or rev > 0:
        next_action = (
            "Boshqa xonada ko‘rilgan va qo‘shimcha tekshiruvdagi buyumlar bo‘yicha xodim izohini kiriting."
        )
    else:
        next_action = (
            "Natijalarni yakuniy ko‘rib chiqing va vakolatli xodim tasdig‘i uchun hisobotni eksport qiling."
        )

    return {
        "result": result,
        "review_items": review_items,
        "next_action": next_action,
    }


def _aggregate_payload_only(metrics: dict[str, Any]) -> dict[str, Any]:
    """Ism, xona, seriya raqami va fayllarsiz faqat agregatlar."""
    sess = metrics.get("session") or {}
    return {
        "total_registry_assets": int(metrics.get("total_assets") or 0),
        "session_state": sess.get("state"),
        "expected": int(sess.get("expected") or 0),
        "seen": int(sess.get("seen") or 0),
        "verified": int(sess.get("verified") or 0),
        "misplaced": int(sess.get("misplaced") or 0),
        "unverified": int(sess.get("unverified") or 0),
        "under_review": int(sess.get("under_review") or 0),
        "missing": int(sess.get("missing") or 0),
        "extra": int(sess.get("extra") or 0),
        "progress_pct": sess.get("progress_pct"),
        "known_missing_uzs": int(sess.get("known_missing_uzs") or 0),
        "missing_unknown_count": int(sess.get("missing_unknown") or 0),
        "procurement_lot_count": int((metrics.get("purchases_summary") or {}).get("lot_count") or 0),
        "procurement_paid_uzs": int((metrics.get("purchases_summary") or {}).get("paid_uzs") or 0),
    }


def _call_optional_llm(aggregates: dict[str, Any]) -> tuple[dict[str, str] | None, str | None]:
    api_key = os.getenv("LLM_API_KEY", "").strip()
    api_url = os.getenv("LLM_API_URL", "").strip()
    model = os.getenv("LLM_MODEL", "gpt-4o-mini").strip()
    try:
        timeout_sec = float(os.getenv("LLM_TIMEOUT_SECONDS", "5"))
    except ValueError:
        timeout_sec = 5.0
    timeout_sec = min(max(timeout_sec, 1.0), 5.0)

    if not api_key or not api_url:
        return None, "LLM kaliti sozlanmagan. Statistik xulosa ko‘rsatildi."

    prompt = (
        "Quyidagi faqat agregat inventarizatsiya ko‘rsatkichlariga asoslanib, "
        "o‘zbek lotinida qisqa JSON qaytaring. Kalitlar: result, review_items, next_action. "
        "Ayblov qo‘ymang, yangi raqam to‘qimang.\n"
        + json.dumps(aggregates, ensure_ascii=False)
    )
    try:
        with httpx.Client(timeout=timeout_sec) as client:
            resp = client.post(
                api_url,
                headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                json={
                    "model": model,
                    "messages": [{"role": "user", "content": prompt}],
                    "temperature": 0.1,
                },
            )
            resp.raise_for_status()
            data = resp.json()
            content = data["choices"][0]["message"]["content"]
            parsed = json.loads(content)
            if not all(isinstance(parsed.get(k), str) and parsed[k].strip() for k in ("result", "review_items", "next_action")):
                return None, "AI javobi kutilgan formatda emas. Statistik xulosa ko‘rsatildi."
            return {
                "result": parsed["result"].strip(),
                "review_items": parsed["review_items"].strip(),
                "next_action": parsed["next_action"].strip(),
            }, None
    except httpx.TimeoutException:
        return None, "AI javobi 5 soniyadan oshdi. Statistik xulosa ko‘rsatildi."
    except Exception:
        return None, "AI xizmati bilan bog‘lanib bo‘lmadi. Statistik xulosa ko‘rsatildi."


def generate_analysis(db: Session, *, mode: str = "statistics", session_id: int | None = None) -> dict[str, Any]:
    metrics_full = get_analytics_data(db, session_id=session_id)
    agg = _aggregate_payload_only(metrics_full)
    fallback_used = False
    fallback_reason = None
    actual_mode = "statistics"
    sections = _build_statistical_summary(metrics_full)

    if mode == "ai":
        ai_sections, err = _call_optional_llm(agg)
        if ai_sections is not None:
            sections = ai_sections
            actual_mode = "ai"
        else:
            fallback_used = True
            fallback_reason = err

    summary_text = f"{sections['result']} {sections['review_items']} {sections['next_action']}"
    return {
        "requested_mode": mode,
        "mode": actual_mode,
        "label": "AI xulosasi (faqat agregatlar)" if actual_mode == "ai" else "Statistik xulosa",
        "fallback_used": fallback_used,
        "fallback_reason": fallback_reason,
        "sections": sections,
        "summary": summary_text,
        "metrics": agg,
        "privacy_note": "Shaxsiy ma’lumotlar, ism, xona, seriya raqami va fayllar tashqi modelga uzatilmaydi.",
    }
