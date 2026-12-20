from datetime import date, datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


MaterialCondition = Literal["MMC", "LMC", "RFS"]
AngleMethod = Literal["sine_bar", "cmm", "protractor"]
UserRole = Literal["quality_engineer", "admin"]


class ExtractedFeatureIn(BaseModel):
    id: str
    characteristic: str
    feature_type: str
    nominal: Optional[float] = None
    unit: str = "in"
    tolerance_plus: Optional[float] = None
    tolerance_minus: Optional[float] = None
    tolerance_type: Optional[str] = None
    gdnt_symbol: Optional[str] = None
    gdnt_value: Optional[float] = None
    datums: list[str] = Field(default_factory=list)
    is_ctq: bool = False
    confidence: float = 1.0
    notes: Optional[str] = None
    material_condition: Optional[str] = None
    is_reference: bool = False
    sheet: Optional[int] = None
    thread_internal: Optional[bool] = None
    angle_method: Optional[str] = None


class ExtractionDocument(BaseModel):
    part_number: str
    drawing_rev: str
    title: str
    units: str
    datums: list[str] = Field(default_factory=list)
    filename_aliases: list[str] = Field(default_factory=list)
    sheet_count: Optional[int] = None
    features: list[ExtractedFeatureIn]


class GageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    gage_id: str
    name: str
    gage_type: str
    units: str
    range_min: float
    range_max: float
    resolution: float
    uncertainty: float
    calibration_due: Optional[date] = None
    location: str
    status: str
    notes: Optional[str] = None


class GageCandidate(BaseModel):
    gage_id: int
    asset_id: str
    name: str
    gage_type: str
    score: float
    covers_range: bool
    passes_ten_to_one: bool
    rationale: str


class GageMatchResult(BaseModel):
    selected: Optional[GageCandidate] = None
    candidates: list[GageCandidate] = Field(default_factory=list)
    rationale: str
    ten_to_one_ok: bool = False
    range_ok: bool = False


class GageImportResult(BaseModel):
    imported: int
    updated: int
    replaced: bool
    gage_count: int
    errors: list[str] = Field(default_factory=list)


class RuleFindingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    drawing_id: int
    plan_item_id: Optional[int] = None
    feature_id: Optional[int] = None
    rule_id: str
    rule_name: str
    result: str
    severity: str
    message: str
    requires_review: bool
    details: Optional[dict[str, Any]] = None


class RuleCatalogItem(BaseModel):
    rule_id: str
    name: str
    description: str
    default_severity: str


class ExtractedFeatureOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    drawing_id: int
    feature_key: str
    characteristic: str
    feature_type: str
    nominal: Optional[float] = None
    unit: str
    tolerance_plus: Optional[float] = None
    tolerance_minus: Optional[float] = None
    tolerance_type: Optional[str] = None
    gdnt_symbol: Optional[str] = None
    gdnt_value: Optional[float] = None
    datums: Optional[list[str]] = None
    is_ctq: bool
    confidence: float
    notes: Optional[str] = None
    material_condition: Optional[str] = None
    is_reference: bool = False
    sheet: Optional[int] = None
    thread_internal: Optional[bool] = None
    angle_method: Optional[str] = None


class DrawingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    filename: str
    original_filename: str
    content_type: str
    file_hash: str
    part_number: Optional[str] = None
    drawing_rev: Optional[str] = None
    title: Optional[str] = None
    units: Optional[str] = None
    status: str
    vision_mode_used: Optional[str] = None
    vision_fallback: bool
    vision_fallback_reason: Optional[str] = None
    page_count: int = 1
    preview_paths: list[str] = Field(default_factory=list)
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    feature_count: int = 0
    pending_review_count: int = 0
    plan_item_count: int = 0


class DrawingDetailOut(DrawingOut):
    extraction_json: Optional[dict[str, Any]] = None
    features: list[ExtractedFeatureOut] = Field(default_factory=list)


class ControlPlanItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    drawing_id: int
    feature_id: int
    item_number: int
    characteristic: str
    nominal: Optional[float] = None
    unit: str
    tolerance_display: str
    gdnt_display: str
    is_ctq: bool
    method_gage: str
    selected_gage_id: Optional[int] = None
    match_rationale: Optional[str] = None
    match_candidates: Optional[list[dict[str, Any]]] = None
    sample_size: str
    sample_frequency: str
    reaction_plan: str
    review_status: str
    requires_review: bool
    confidence: float
    sheet: Optional[int] = None
    is_reference: bool = False
    material_condition: Optional[str] = None
    findings: list[RuleFindingOut] = Field(default_factory=list)
    selected_gage: Optional[GageOut] = None


class ReviewQueueItemOut(ControlPlanItemOut):
    drawing_filename: str = ""
    part_number: Optional[str] = None
    drawing_rev: Optional[str] = None


class ReviewDecisionIn(BaseModel):
    comment: Optional[str] = None
    override_gage_id: Optional[int] = None
    decided_by: Optional[str] = None


class ReviewDecisionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    plan_item_id: int
    decision: str
    comment: Optional[str] = None
    override_gage_id: Optional[int] = None
    decided_by: str
    decided_at: Optional[datetime] = None


class ControlPlanOut(BaseModel):
    drawing: DrawingOut
    items: list[ControlPlanItemOut]
    findings: list[RuleFindingOut]
    export_ready: bool
    flags_cleared: bool = False
    released: bool = False
    released_by: Optional[str] = None
    released_at: Optional[datetime] = None
    pending_review_count: int
    approved_count: int
    rejected_count: int
    auto_approved_count: int


class HealthOut(BaseModel):
    status: str
    vision_mode: str
    live_vision_available: bool
    llm_available: bool = False
    database: str
    gage_count: int
    drawing_count: int = 0
    cal_overdue_count: int = 0
    last_processed_at: Optional[datetime] = None


class FeaturePatchIn(BaseModel):
    characteristic: Optional[str] = None
    nominal: Optional[float] = None
    tolerance_plus: Optional[float] = None
    tolerance_minus: Optional[float] = None
    accept: bool = False


class FloorPlanItemOut(BaseModel):
    item_number: int
    characteristic: str
    nominal: Optional[float] = None
    unit: str
    tolerance_display: str
    method_gage: str
    sample_size: str
    sample_frequency: str
    is_ctq: bool
    sheet: Optional[int] = None


class FloorPlanOut(BaseModel):
    drawing_id: int
    part_number: Optional[str] = None
    drawing_rev: Optional[str] = None
    title: Optional[str] = None
    export_ready: bool
    released: bool = False
    pending_review_count: int
    items: list[FloorPlanItemOut] = Field(default_factory=list)


class FloorGageOut(BaseModel):
    gage_id: str
    name: str
    gage_type: str
    units: str
    range_min: float
    range_max: float
    location: str
    status: str


class FloorInspectionIn(BaseModel):
    drawing_id: Optional[int] = None
    part_number: str
    serial: str
    work_center: str
    qty_inspected: int = Field(ge=1, default=1)
    defect_count: int = Field(ge=0, le=3, default=0)
    inspector_name: str = "Floor inspector"
    photo_name: Optional[str] = None
    photo_id: Optional[int] = None
    notes: Optional[str] = None


class FloorInspectionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    drawing_id: Optional[int] = None
    part_number: str
    serial: str
    work_center: str
    qty_inspected: int
    defect_count: int
    inspector_name: str
    photo_name: Optional[str] = None
    photo_id: Optional[int] = None
    photo_url: Optional[str] = None
    notes: Optional[str] = None
    created_at: Optional[datetime] = None


class FloorPhotoOut(BaseModel):
    id: int
    original_filename: str
    content_type: str
    byte_size: int
    url: str


class FloorChatMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    thread_id: str
    role: str
    body: str
    provenance: Optional[str] = None
    channel: str = "app"
    sender: Optional[str] = None
    created_at: Optional[datetime] = None


class FloorAskIn(BaseModel):
    question: str
    thread_id: Optional[str] = None


class FloorAskOut(BaseModel):
    answer: str
    provenance: str
    latency_ms: int
    thread_id: str
    messages: list[FloorChatMessageOut] = Field(default_factory=list)


class FloorSmsIn(BaseModel):
    from_: str = Field(alias="from")
    body: str

    model_config = ConfigDict(populate_by_name=True)


class FloorSmsOut(BaseModel):
    reply: str
    provenance: str
    thread_id: str
    sms_ready: bool = True


class ProcessResultOut(BaseModel):
    drawing: DrawingDetailOut
    plan: ControlPlanOut


class PlanReleaseOut(BaseModel):
    drawing_id: int
    released: bool
    released_by: Optional[str] = None
    released_at: Optional[datetime] = None
    flags_cleared: bool
    export_ready: bool


class ViewInterpretIn(BaseModel):
    query: str


class ViewInterpretOut(BaseModel):
    status: str = "all"
    ctq: bool = False
    nist: bool = False
    cal_overdue: bool = False
    low_confidence: bool = False
    sheet: Optional[int] = None
    drawing: Optional[str] = None
    rule: Optional[str] = None
    search: Optional[str] = None
    sort_flags_desc: bool = False
    group_by: str = "none"
    source: str = "local"
    note: str


class LoginIn(BaseModel):
    username: str
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    display_name: str
    role: str
    is_active: bool


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class UserCreateIn(BaseModel):
    username: str
    password: str
    display_name: str
    role: UserRole = "quality_engineer"


RuleResult = Literal["pass", "fail", "warn"]
Severity = Literal["info", "warning", "error", "critical"]
ReviewStatus = Literal["auto_approved", "pending_review", "approved", "rejected"]
