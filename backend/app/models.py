from datetime import date, datetime
from typing import Any, Optional

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    display_name: Mapped[str] = mapped_column(String(128))
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(32), index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())


class Drawing(Base):
    __tablename__ = "drawings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    filename: Mapped[str] = mapped_column(String(255))
    original_filename: Mapped[str] = mapped_column(String(255))
    content_type: Mapped[str] = mapped_column(String(128), default="application/octet-stream")
    file_hash: Mapped[str] = mapped_column(String(64), index=True)
    stored_path: Mapped[str] = mapped_column(String(512))
    part_number: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    drawing_rev: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)
    title: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    units: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="uploaded")
    vision_mode_used: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    vision_fallback: Mapped[bool] = mapped_column(Boolean, default=False)
    vision_fallback_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    extraction_json: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    page_count: Mapped[int] = mapped_column(Integer, default=1)
    preview_paths: Mapped[Optional[list[str]]] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), onupdate=func.now()
    )

    features: Mapped[list["ExtractedFeature"]] = relationship(
        back_populates="drawing", cascade="all, delete-orphan"
    )
    plan_items: Mapped[list["ControlPlanItem"]] = relationship(
        back_populates="drawing", cascade="all, delete-orphan"
    )
    findings: Mapped[list["RuleFinding"]] = relationship(
        back_populates="drawing", cascade="all, delete-orphan"
    )
    release: Mapped[Optional["PlanRelease"]] = relationship(
        back_populates="drawing", cascade="all, delete-orphan", uselist=False
    )


class ExtractedFeature(Base):
    __tablename__ = "extracted_features"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    drawing_id: Mapped[int] = mapped_column(ForeignKey("drawings.id"), index=True)
    feature_key: Mapped[str] = mapped_column(String(64))
    characteristic: Mapped[str] = mapped_column(String(255))
    feature_type: Mapped[str] = mapped_column(String(64))
    nominal: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    unit: Mapped[str] = mapped_column(String(16), default="in")
    tolerance_plus: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    tolerance_minus: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    tolerance_type: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    gdnt_symbol: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    gdnt_value: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    datums: Mapped[Optional[list[str]]] = mapped_column(JSON, nullable=True)
    is_ctq: Mapped[bool] = mapped_column(Boolean, default=False)
    confidence: Mapped[float] = mapped_column(Float, default=1.0)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    raw_json: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    material_condition: Mapped[Optional[str]] = mapped_column(String(8), nullable=True)
    is_reference: Mapped[bool] = mapped_column(Boolean, default=False)
    sheet: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    thread_internal: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)
    angle_method: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)

    drawing: Mapped["Drawing"] = relationship(back_populates="features")
    plan_items: Mapped[list["ControlPlanItem"]] = relationship(back_populates="feature")


class Gage(Base):
    __tablename__ = "gages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    gage_id: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(255))
    gage_type: Mapped[str] = mapped_column(String(64), index=True)
    units: Mapped[str] = mapped_column(String(16), default="in")
    range_min: Mapped[float] = mapped_column(Float)
    range_max: Mapped[float] = mapped_column(Float)
    resolution: Mapped[float] = mapped_column(Float)
    uncertainty: Mapped[float] = mapped_column(Float)
    calibration_due: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    location: Mapped[str] = mapped_column(String(128), default="Gage crib")
    status: Mapped[str] = mapped_column(String(32), default="available", index=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)


class ControlPlanItem(Base):
    __tablename__ = "control_plan_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    drawing_id: Mapped[int] = mapped_column(ForeignKey("drawings.id"), index=True)
    feature_id: Mapped[int] = mapped_column(ForeignKey("extracted_features.id"), index=True)
    item_number: Mapped[int] = mapped_column(Integer)
    characteristic: Mapped[str] = mapped_column(String(255))
    nominal: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    unit: Mapped[str] = mapped_column(String(16), default="in")
    tolerance_display: Mapped[str] = mapped_column(String(128), default="")
    gdnt_display: Mapped[str] = mapped_column(String(128), default="")
    is_ctq: Mapped[bool] = mapped_column(Boolean, default=False)
    method_gage: Mapped[str] = mapped_column(String(255), default="")
    selected_gage_id: Mapped[Optional[int]] = mapped_column(ForeignKey("gages.id"), nullable=True)
    match_rationale: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    match_candidates: Mapped[Optional[list[dict[str, Any]]]] = mapped_column(JSON, nullable=True)
    sample_size: Mapped[str] = mapped_column(String(64), default="")
    sample_frequency: Mapped[str] = mapped_column(String(64), default="")
    reaction_plan: Mapped[str] = mapped_column(Text, default="")
    review_status: Mapped[str] = mapped_column(String(32), default="auto_approved", index=True)
    requires_review: Mapped[bool] = mapped_column(Boolean, default=False)
    confidence: Mapped[float] = mapped_column(Float, default=1.0)
    sheet: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    is_reference: Mapped[bool] = mapped_column(Boolean, default=False)
    material_condition: Mapped[Optional[str]] = mapped_column(String(8), nullable=True)

    drawing: Mapped["Drawing"] = relationship(back_populates="plan_items")
    feature: Mapped["ExtractedFeature"] = relationship(back_populates="plan_items")
    selected_gage: Mapped[Optional["Gage"]] = relationship()
    findings: Mapped[list["RuleFinding"]] = relationship(back_populates="plan_item")
    decisions: Mapped[list["ReviewDecision"]] = relationship(
        back_populates="plan_item", cascade="all, delete-orphan"
    )


class ReviewDecision(Base):
    __tablename__ = "review_decisions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    plan_item_id: Mapped[int] = mapped_column(ForeignKey("control_plan_items.id"), index=True)
    decision: Mapped[str] = mapped_column(String(16))
    comment: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    override_gage_id: Mapped[Optional[int]] = mapped_column(ForeignKey("gages.id"), nullable=True)
    decided_by: Mapped[str] = mapped_column(String(128), default="Quality Engineer")
    decided_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    plan_item: Mapped["ControlPlanItem"] = relationship(back_populates="decisions")
    override_gage: Mapped[Optional["Gage"]] = relationship()


class RuleFinding(Base):
    __tablename__ = "rule_findings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    drawing_id: Mapped[int] = mapped_column(ForeignKey("drawings.id"), index=True)
    plan_item_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("control_plan_items.id"), nullable=True, index=True
    )
    feature_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("extracted_features.id"), nullable=True
    )
    rule_id: Mapped[str] = mapped_column(String(64), index=True)
    rule_name: Mapped[str] = mapped_column(String(128))
    result: Mapped[str] = mapped_column(String(16))
    severity: Mapped[str] = mapped_column(String(16))
    message: Mapped[str] = mapped_column(Text)
    requires_review: Mapped[bool] = mapped_column(Boolean, default=False)
    details: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)

    drawing: Mapped["Drawing"] = relationship(back_populates="findings")
    plan_item: Mapped[Optional["ControlPlanItem"]] = relationship(back_populates="findings")


class FloorInspection(Base):
    __tablename__ = "floor_inspections"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    drawing_id: Mapped[Optional[int]] = mapped_column(ForeignKey("drawings.id"), nullable=True, index=True)
    part_number: Mapped[str] = mapped_column(String(64), index=True)
    serial: Mapped[str] = mapped_column(String(64))
    work_center: Mapped[str] = mapped_column(String(64))
    qty_inspected: Mapped[int] = mapped_column(Integer, default=1)
    defect_count: Mapped[int] = mapped_column(Integer, default=0)
    inspector_name: Mapped[str] = mapped_column(String(128), default="Floor inspector")
    photo_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    photo_id: Mapped[Optional[int]] = mapped_column(ForeignKey("floor_photos.id"), nullable=True)
    photo_path: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    photo_content_type: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    photo: Mapped[Optional["FloorPhoto"]] = relationship()


class PlanRelease(Base):
    __tablename__ = "plan_releases"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    drawing_id: Mapped[int] = mapped_column(ForeignKey("drawings.id"), unique=True, index=True)
    released_by: Mapped[str] = mapped_column(String(128))
    released_by_user_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True)
    released_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    drawing: Mapped["Drawing"] = relationship(back_populates="release")


class FloorPhoto(Base):
    __tablename__ = "floor_photos"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    original_filename: Mapped[str] = mapped_column(String(255))
    stored_path: Mapped[str] = mapped_column(String(512))
    content_type: Mapped[str] = mapped_column(String(128))
    byte_size: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())


class FloorChatMessage(Base):
    __tablename__ = "floor_chat_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    thread_id: Mapped[str] = mapped_column(String(128), index=True)
    role: Mapped[str] = mapped_column(String(16))
    body: Mapped[str] = mapped_column(Text)
    provenance: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    channel: Mapped[str] = mapped_column(String(16), default="app")
    sender: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
