from __future__ import annotations

DEMO_ORG_NAME = "Demo universitet"
DEMO_USER_LABEL = "Demo operator"
DEMO_DB_USER_VERSION = 202601
PUBLIC_PROCUREMENT_SOURCE_URL = (
    "https://api-portal.gov.uz/uploads/199/2025/08/20/"
    "1af1ee98-e908-41bd-44ce-64607350e80c_media_.pdf"
)

# Texnik holatlar (tekshiruv natijasidan mustaqil)
CONDITION_CODES = ("NEW", "WORKING", "NEEDS_REPAIR", "IN_REPAIR", "UNUSABLE")
CONDITION_LABELS: dict[str, str] = {
    "NEW": "Yangi",
    "WORKING": "Ishlaydi",
    "NEEDS_REPAIR": "Ta’mirtalab",
    "IN_REPAIR": "Ta’mirda",
    "UNUSABLE": "Yaroqsiz",
}
CONDITION_INPUT_MAP: dict[str, str] = {
    "new": "NEW",
    "yangi": "NEW",
    "working": "WORKING",
    "ishlaydi": "WORKING",
    "needs_repair": "NEEDS_REPAIR",
    "ta'mirtalab": "NEEDS_REPAIR",
    "ta’mirtalab": "NEEDS_REPAIR",
    "tamirtalab": "NEEDS_REPAIR",
    "in_repair": "IN_REPAIR",
    "ta'mirda": "IN_REPAIR",
    "ta’mirda": "IN_REPAIR",
    "tamirda": "IN_REPAIR",
    "unusable": "UNUSABLE",
    "yaroqsiz": "UNUSABLE",
}

# Moliyalashtirish manbalari (jihozlar uchun)
FUNDING_CODES = ("STATE_BUDGET", "OFF_BUDGET", "GRANT", "SPONSORSHIP", "OTHER")
FUNDING_LABELS: dict[str, str] = {
    "STATE_BUDGET": "Davlat budjeti",
    "OFF_BUDGET": "Budjetdan tashqari mablag‘",
    "GRANT": "Grant",
    "SPONSORSHIP": "Homiylik",
    "OTHER": "Boshqa",
}
FUNDING_INPUT_MAP: dict[str, str] = {
    "state_budget": "STATE_BUDGET",
    "davlat budjeti": "STATE_BUDGET",
    "off_budget": "OFF_BUDGET",
    "budjetdan tashqari mablag'": "OFF_BUDGET",
    "budjetdan tashqari mablag‘": "OFF_BUDGET",
    "budjetdan tashqari mablag": "OFF_BUDGET",
    "grant": "GRANT",
    "sponsorship": "SPONSORSHIP",
    "homiylik": "SPONSORSHIP",
    "other": "OTHER",
    "boshqa": "OTHER",
}

# Inventarizatsiya holatlari
ITEM_STATUS_CODES = ("UNVERIFIED", "VERIFIED", "MISPLACED", "UNDER_REVIEW", "MISSING")
ALL_SCAN_STATUS_CODES = (*ITEM_STATUS_CODES, "EXTRA")
STATUS_LABELS: dict[str, str] = {
    "UNVERIFIED": "Tekshirilmagan",
    "VERIFIED": "Joyida tasdiqlangan",
    "MISPLACED": "Boshqa xonada ko‘rilgan",
    "UNDER_REVIEW": "Qo‘shimcha tekshiruvda",
    "MISSING": "Tasdiqlangan kamomad",
    "EXTRA": "Qamrovdan tashqari",
}

SESSION_STATES = ("OPEN", "REVIEW", "CLOSED")
SESSION_STATE_LABELS: dict[str, str] = {
    "OPEN": "Ochiq",
    "REVIEW": "Ko‘rib chiqish",
    "CLOSED": "Yopilgan",
}

# Ruxsat etilgan holat o‘tishlari (05-bo‘lim stateDiagram-v2)
ALLOWED_STATUS_TRANSITIONS: dict[str, set[str]] = {
    "UNVERIFIED": {"VERIFIED", "MISPLACED", "UNDER_REVIEW"},
    "UNDER_REVIEW": {"VERIFIED", "MISPLACED", "MISSING"},
    "MISSING": {"UNDER_REVIEW"},
    "MISPLACED": {"VERIFIED", "UNDER_REVIEW"},
    "VERIFIED": {"VERIFIED", "MISPLACED", "UNDER_REVIEW"},
}

REPORT_TYPES: dict[str, str] = {
    "general": "Umumiy inventarizatsiya",
    "unverified": "Tekshirilmaganlar",
    "missing": "Tasdiqlangan kamomad",
    "responsible": "Mas’ullar kesimida",
    "condition": "Texnik holat",
    "departments": "Bo‘limlar va qiymatlar",
    "discrepancies": "Barcha nomuvofiqliklar",
}

TECH_CATEGORIES = {"Kompyuter", "Printer", "Tarmoq"}


def normalize_condition(value: str | None) -> str | None:
    if value is None:
        return None
    raw = value.strip()
    if not raw:
        return None
    if raw.upper() in CONDITION_CODES:
        return raw.upper()
    key = raw.lower().replace("ʻ", "’").replace("‘", "’")
    if key in CONDITION_INPUT_MAP:
        return CONDITION_INPUT_MAP[key]
    key_ascii = key.replace("’", "'")
    return CONDITION_INPUT_MAP.get(key_ascii)


def normalize_funding(value: str | None) -> str | None:
    if value is None:
        return None
    raw = value.strip()
    if not raw:
        return None
    if raw.upper() in FUNDING_CODES:
        return raw.upper()
    key = raw.lower().replace("ʻ", "’").replace("‘", "’")
    if key in FUNDING_INPUT_MAP:
        return FUNDING_INPUT_MAP[key]
    key_ascii = key.replace("’", "'")
    return FUNDING_INPUT_MAP.get(key_ascii)


def format_uzs(amount: int | None) -> str:
    if amount is None:
        return "Ma’lumot yo‘q"
    return f"{int(amount):,}".replace(",", " ") + " so‘m"


def condition_label(code: str | None) -> str:
    if not code:
        return "Ma’lumot yo‘q"
    return CONDITION_LABELS.get(code, code)


def funding_label(code: str | None) -> str:
    if not code:
        return "Ma’lumot yo‘q"
    return FUNDING_LABELS.get(code, code)


def status_label(code: str | None) -> str:
    if not code:
        return "Ma’lumot yo‘q"
    return STATUS_LABELS.get(code, code)
