from sqlalchemy.orm import Session

from app.models import ControlPlanItem, Drawing, ExtractedFeature, RuleFinding
from app.schemas import (
    ControlPlanItemOut,
    ControlPlanOut,
    DrawingDetailOut,
    DrawingOut,
    ExtractedFeatureOut,
    GageOut,
    ReviewQueueItemOut,
    RuleFindingOut,
)
from app.services.control_plan import load_plan_items
from app.services.release import drawing_export_ready, drawing_flags_cleared, get_release
from app.services.sheets import infer_sheet_number


def drawing_counts(db: Session, drawing: Drawing) -> tuple[int, int, int]:
    feature_count = len(drawing.features) if drawing.features is not None else 0
    plan_item_count = len(drawing.plan_items) if drawing.plan_items is not None else 0
    pending = sum(1 for item in drawing.plan_items if item.review_status == "pending_review")
    return feature_count, pending, plan_item_count


def serialize_drawing(db: Session, drawing: Drawing) -> DrawingOut:
    feature_count, pending, plan_item_count = drawing_counts(db, drawing)
    page_count = drawing.page_count or 1
    preview_paths = [f"/api/drawings/{drawing.id}/previews/{page}" for page in range(1, page_count + 1)]
    return DrawingOut(
        id=drawing.id,
        filename=drawing.filename,
        original_filename=drawing.original_filename,
        content_type=drawing.content_type,
        file_hash=drawing.file_hash,
        part_number=drawing.part_number,
        drawing_rev=drawing.drawing_rev,
        title=drawing.title,
        units=drawing.units,
        status=drawing.status,
        vision_mode_used=drawing.vision_mode_used,
        vision_fallback=drawing.vision_fallback,
        vision_fallback_reason=drawing.vision_fallback_reason,
        page_count=page_count,
        preview_paths=preview_paths,
        created_at=drawing.created_at,
        updated_at=drawing.updated_at,
        feature_count=feature_count,
        pending_review_count=pending,
        plan_item_count=plan_item_count,
    )


def serialize_drawing_detail(db: Session, drawing: Drawing) -> DrawingDetailOut:
    base = serialize_drawing(db, drawing)
    return DrawingDetailOut(
        **base.model_dump(),
        extraction_json=drawing.extraction_json,
        features=[_serialize_feature(drawing, f) for f in drawing.features],
    )


def serialize_finding(finding: RuleFinding) -> RuleFindingOut:
    return RuleFindingOut.model_validate(finding)


def _serialize_feature(drawing: Drawing, feature: ExtractedFeature) -> ExtractedFeatureOut:
    payload = ExtractedFeatureOut.model_validate(feature)
    payload.sheet = infer_sheet_number(feature.sheet, drawing.page_count or 1, feature_key=feature.feature_key)
    return payload


def serialize_plan_item(item: ControlPlanItem) -> ControlPlanItemOut:
    gage = GageOut.model_validate(item.selected_gage) if item.selected_gage else None
    findings = [serialize_finding(f) for f in item.findings]
    return ControlPlanItemOut(
        id=item.id,
        drawing_id=item.drawing_id,
        feature_id=item.feature_id,
        item_number=item.item_number,
        characteristic=item.characteristic,
        nominal=item.nominal,
        unit=item.unit,
        tolerance_display=item.tolerance_display,
        gdnt_display=item.gdnt_display,
        is_ctq=item.is_ctq,
        method_gage=item.method_gage,
        selected_gage_id=item.selected_gage_id,
        match_rationale=item.match_rationale,
        match_candidates=item.match_candidates,
        sample_size=item.sample_size,
        sample_frequency=item.sample_frequency,
        reaction_plan=item.reaction_plan,
        review_status=item.review_status,
        requires_review=item.requires_review,
        confidence=item.confidence,
        sheet=item.sheet or 1,
        is_reference=bool(item.is_reference),
        material_condition=item.material_condition,
        findings=findings,
        selected_gage=gage,
    )


def serialize_review_item(item: ControlPlanItem) -> ReviewQueueItemOut:
    base = serialize_plan_item(item)
    drawing = item.drawing
    return ReviewQueueItemOut(
        **base.model_dump(),
        drawing_filename=drawing.original_filename if drawing else "",
        part_number=drawing.part_number if drawing else None,
        drawing_rev=drawing.drawing_rev if drawing else None,
    )


def serialize_control_plan(db: Session, drawing: Drawing) -> ControlPlanOut:
    items = load_plan_items(db, drawing.id)
    findings = (
        db.query(RuleFinding)
        .filter(RuleFinding.drawing_id == drawing.id)
        .order_by(RuleFinding.id)
        .all()
    )
    pending = sum(1 for item in items if item.review_status == "pending_review")
    approved = sum(1 for item in items if item.review_status == "approved")
    rejected = sum(1 for item in items if item.review_status == "rejected")
    auto = sum(1 for item in items if item.review_status == "auto_approved")
    release = get_release(db, drawing.id)
    flags_cleared = drawing_flags_cleared(db, drawing.id)
    released = release is not None
    return ControlPlanOut(
        drawing=serialize_drawing(db, drawing),
        items=[serialize_plan_item(item) for item in items],
        findings=[serialize_finding(f) for f in findings],
        export_ready=drawing_export_ready(db, drawing.id),
        flags_cleared=flags_cleared,
        released=released,
        released_by=release.released_by if release else None,
        released_at=release.released_at if release else None,
        pending_review_count=pending,
        approved_count=approved,
        rejected_count=rejected,
        auto_approved_count=auto,
    )
