from __future__ import annotations

import re
from datetime import date
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def validate_iso_date(v: str | None) -> str | None:
    if v is None:
        return None
    s = v.strip()
    if not s:
        return None
    if not DATE_RE.match(s):
        raise ValueError("Sana YYYY-MM-DD formatida bo‘lishi kerak")
    try:
        date.fromisoformat(s)
    except ValueError as exc:
        raise ValueError("Noto‘g‘ri sana qiymati") from exc
    return s


class AssetCreate(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str = Field(..., min_length=1, max_length=255)
    category_id: int
    type: str = Field(..., min_length=1, max_length=120)
    manufacturer: str | None = None
    model: str | None = None
    serial_no: str | None = None
    inventory_no: str | None = None
    condition: str = "WORKING"
    purchase_date: str | None = None
    cost_uzs: int | None = None
    residual_uzs: int | None = None
    funding: str | None = None
    contract_no: str | None = None
    purchase_id: int | None = None
    useful_months: int | None = None
    warranty_months: int | None = None
    organization: str | None = None
    location_id: int | None = None
    building: str | None = None
    floor: str | None = None
    department: str | None = None
    room: str | None = None
    responsible_id: int
    user_employee_id: int | None = None
    assigned_on: str
    note: str | None = None

    @field_validator("purchase_date", "assigned_on")
    @classmethod
    def _check_dates(cls, v: str | None) -> str | None:
        return validate_iso_date(v)

    @field_validator("cost_uzs", "residual_uzs", "useful_months", "warranty_months")
    @classmethod
    def _check_non_negative(cls, v: int | None) -> int | None:
        if v is not None and v < 0:
            raise ValueError("Qiymat manfiy bo‘lishi mumkin emas")
        return v


class AssetUpdate(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str | None = None
    category_id: int | None = None
    type: str | None = None
    manufacturer: str | None = None
    model: str | None = None
    serial_no: str | None = None
    inventory_no: str | None = None
    condition: str | None = None
    purchase_date: str | None = None
    cost_uzs: int | None = None
    residual_uzs: int | None = None
    funding: str | None = None
    contract_no: str | None = None
    purchase_id: int | None = None
    useful_months: int | None = None
    warranty_months: int | None = None
    location_id: int | None = None
    responsible_id: int | None = None
    user_employee_id: int | None = None
    assigned_on: str | None = None
    note: str | None = None
    reason: str | None = None

    @field_validator("purchase_date", "assigned_on")
    @classmethod
    def _check_dates(cls, v: str | None) -> str | None:
        return validate_iso_date(v)

    @field_validator("cost_uzs", "residual_uzs", "useful_months", "warranty_months")
    @classmethod
    def _check_non_negative(cls, v: int | None) -> int | None:
        if v is not None and v < 0:
            raise ValueError("Qiymat manfiy bo‘lishi mumkin emas")
        return v


class SessionCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    scope_type: str = Field(default="all", pattern="^(all|department|location)$")
    department: str | None = None
    location_id: int | None = None
    note: str | None = None
    started_date: str | None = None


class ResolveRequest(BaseModel):
    raw_code: str = Field(..., min_length=1)
    observed_location_id: int | None = None


class ScanRequest(BaseModel):
    request_id: str = Field(..., min_length=1, max_length=80)
    method: str = Field(default="manual", pattern="^(camera|file|manual)$")
    raw_code: str = Field(..., min_length=1, max_length=255)
    observed_location_id: int | None = None
    condition: str | None = None
    confirmed: bool = True
    note: str | None = None
    reverify_reason: str | None = None
    mark_under_review: bool = False


class ItemUpdateRequest(BaseModel):
    status: str | None = None
    observed_location_id: int | None = None
    observed_condition: str | None = None
    note: str | None = None
    reason: str | None = None
    confirmed: bool = False


class SessionCloseRequest(BaseModel):
    confirm_unverified: bool = False
    note: str | None = None


class AnalysisRequest(BaseModel):
    mode: str = Field(default="statistics", pattern="^(ai|statistics)$")
    session_id: int | None = None


class AiChatMessage(BaseModel):
    role: str = Field(..., pattern="^(user|assistant)$")
    content: str = Field(..., min_length=1, max_length=4000)


class AiChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    history: list[AiChatMessage] = Field(default_factory=list, max_length=20)


class ApiError(BaseModel):
    code: str
    message: str
    field: str | None = None


class PaginatedResponse(BaseModel):
    items: list[dict[str, Any]]
    total: int
    page: int
    page_size: int
