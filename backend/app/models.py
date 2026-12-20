from __future__ import annotations

from sqlalchemy import (
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


class Employee(Base):
    __tablename__ = "employees"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    full_name: Mapped[str] = mapped_column(String(200), nullable=False)
    position: Mapped[str] = mapped_column(String(150), nullable=False)
    department: Mapped[str] = mapped_column(String(150), nullable=False)


class Location(Base):
    __tablename__ = "locations"
    __table_args__ = (
        UniqueConstraint(
            "organization", "building", "room", "department", name="uq_location_org_bldg_room_dept"
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    organization: Mapped[str] = mapped_column(String(200), nullable=False)
    building: Mapped[str] = mapped_column(String(150), nullable=False)
    floor: Mapped[str | None] = mapped_column(String(50), nullable=True)
    department: Mapped[str] = mapped_column(String(150), nullable=False)
    room: Mapped[str] = mapped_column(String(100), nullable=False)


class Category(Base):
    __tablename__ = "categories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)


class OpenDataPurchase(Base):
    __tablename__ = "open_data_purchases"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    buyer_stir: Mapped[str] = mapped_column(String(50), nullable=False)
    lot_no: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    subject: Mapped[str] = mapped_column(String(255), nullable=False)
    contract_date: Mapped[str] = mapped_column(String(10), nullable=False)
    initial_uzs: Mapped[int] = mapped_column(Integer, nullable=False)
    paid_uzs: Mapped[int] = mapped_column(Integer, nullable=False)
    funding: Mapped[str] = mapped_column(String(150), nullable=False)
    source_url: Mapped[str] = mapped_column(Text, nullable=False)


class Asset(Base):
    __tablename__ = "assets"
    __table_args__ = (
        Index("idx_assets_serial_no", "serial_no"),
        Index("idx_assets_location_id", "location_id"),
        Index("idx_assets_responsible_id", "responsible_id"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    inventory_no: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    type: Mapped[str] = mapped_column(String(120), nullable=False)
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id", ondelete="RESTRICT"), nullable=False)
    manufacturer: Mapped[str | None] = mapped_column(String(150), nullable=True)
    model: Mapped[str | None] = mapped_column(String(150), nullable=True)
    serial_no: Mapped[str | None] = mapped_column(String(150), nullable=True)
    condition: Mapped[str] = mapped_column(String(30), nullable=False)
    image_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    purchase_date: Mapped[str | None] = mapped_column(String(10), nullable=True)
    cost_uzs: Mapped[int | None] = mapped_column(Integer, nullable=True)
    residual_uzs: Mapped[int | None] = mapped_column(Integer, nullable=True)
    funding: Mapped[str | None] = mapped_column(String(50), nullable=True)
    contract_no: Mapped[str | None] = mapped_column(String(120), nullable=True)
    purchase_id: Mapped[int | None] = mapped_column(
        ForeignKey("open_data_purchases.id", ondelete="SET NULL"), nullable=True
    )
    useful_months: Mapped[int | None] = mapped_column(Integer, nullable=True)
    warranty_months: Mapped[int | None] = mapped_column(Integer, nullable=True)
    location_id: Mapped[int] = mapped_column(ForeignKey("locations.id", ondelete="RESTRICT"), nullable=False)
    responsible_id: Mapped[int] = mapped_column(ForeignKey("employees.id", ondelete="RESTRICT"), nullable=False)
    user_employee_id: Mapped[int | None] = mapped_column(
        ForeignKey("employees.id", ondelete="SET NULL"), nullable=True
    )
    assigned_on: Mapped[str] = mapped_column(String(10), nullable=False)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), nullable=False)
    updated_at: Mapped[str] = mapped_column(String(40), nullable=False)

    category: Mapped[Category] = relationship("Category")
    location: Mapped[Location] = relationship("Location")
    responsible: Mapped[Employee] = relationship("Employee", foreign_keys=[responsible_id])
    user_employee: Mapped[Employee | None] = relationship("Employee", foreign_keys=[user_employee_id])
    purchase: Mapped[OpenDataPurchase | None] = relationship("OpenDataPurchase")


class InventorySession(Base):
    __tablename__ = "inventory_sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    scope_json: Mapped[str] = mapped_column(Text, nullable=False)
    state: Mapped[str] = mapped_column(String(20), nullable=False)
    started_at: Mapped[str] = mapped_column(String(40), nullable=False)
    closed_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)


class InventoryItem(Base):
    __tablename__ = "inventory_items"
    __table_args__ = (
        UniqueConstraint("session_id", "asset_id", name="uq_inv_item_session_asset"),
        Index("idx_inv_items_session_status", "session_id", "status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    session_id: Mapped[int] = mapped_column(
        ForeignKey("inventory_sessions.id", ondelete="CASCADE"), nullable=False
    )
    asset_id: Mapped[str] = mapped_column(ForeignKey("assets.id", ondelete="RESTRICT"), nullable=False)
    snapshot_json: Mapped[str] = mapped_column(Text, nullable=False)
    expected_location_id: Mapped[int] = mapped_column(
        ForeignKey("locations.id", ondelete="RESTRICT"), nullable=False
    )
    observed_location_id: Mapped[int | None] = mapped_column(
        ForeignKey("locations.id", ondelete="RESTRICT"), nullable=True
    )
    responsible_id: Mapped[int] = mapped_column(
        ForeignKey("employees.id", ondelete="RESTRICT"), nullable=False
    )
    residual_uzs: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(String(30), nullable=False)
    observed_condition: Mapped[str | None] = mapped_column(String(30), nullable=True)
    checked_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)

    session: Mapped[InventorySession] = relationship("InventorySession")
    asset: Mapped[Asset] = relationship("Asset")
    expected_location: Mapped[Location] = relationship("Location", foreign_keys=[expected_location_id])
    observed_location: Mapped[Location | None] = relationship(
        "Location", foreign_keys=[observed_location_id]
    )
    responsible: Mapped[Employee] = relationship("Employee", foreign_keys=[responsible_id])


class InventoryScan(Base):
    __tablename__ = "inventory_scans"
    __table_args__ = (Index("idx_inv_scans_session_raw_code", "session_id", "raw_code"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    request_id: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    session_id: Mapped[int] = mapped_column(
        ForeignKey("inventory_sessions.id", ondelete="CASCADE"), nullable=False
    )
    asset_id: Mapped[str | None] = mapped_column(
        ForeignKey("assets.id", ondelete="SET NULL"), nullable=True
    )
    raw_code: Mapped[str] = mapped_column(String(255), nullable=False)
    method: Mapped[str] = mapped_column(String(30), nullable=False)
    observed_location_id: Mapped[int | None] = mapped_column(
        ForeignKey("locations.id", ondelete="RESTRICT"), nullable=True
    )
    result: Mapped[str] = mapped_column(String(40), nullable=False)
    scanned_at: Mapped[str] = mapped_column(String(40), nullable=False)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)

    asset: Mapped[Asset | None] = relationship("Asset")
    observed_location: Mapped[Location | None] = relationship("Location")


class AssetHistory(Base):
    __tablename__ = "asset_history"
    __table_args__ = (Index("idx_asset_history_asset_created", "asset_id", "created_at"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    asset_id: Mapped[str] = mapped_column(ForeignKey("assets.id", ondelete="CASCADE"), nullable=False)
    session_id: Mapped[int | None] = mapped_column(
        ForeignKey("inventory_sessions.id", ondelete="SET NULL"), nullable=True
    )
    action: Mapped[str] = mapped_column(String(60), nullable=False)
    before_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    after_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), nullable=False)
