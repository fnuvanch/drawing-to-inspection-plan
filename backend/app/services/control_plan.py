"""Build control plan items from features, gage matches, and rule results."""

from __future__ import annotations

from pathlib import Path

from sqlalchemy.orm import Session, selectinload

from app.models import ControlPlanItem, Drawing, ExtractedFeature, Gage, RuleFinding
from app.schemas import ExtractionDocument, ExtractedFeatureIn
from app.services.gage_matcher import match_feature
from app.services.previews import ensure_previews
from app.services.rules_engine import RuleContext, evaluate_feature, requires_human_review
from app.services.tolerance import format_gdnt, format_tolerance, is_reference_feature
from app.services.vision import extract_drawing


def persist_extraction(db: Session, drawing: Drawing, extraction: dict) -> list[ExtractedFeature]:
    document = ExtractionDocument.model_validate(extraction)
    drawing.extraction_json = document.model_dump()
    drawing.part_number = document.part_number
    drawing.drawing_rev = document.drawing_rev
    drawing.title = document.title
    drawing.units = document.units
    drawing.status = "extracted"

    for existing in list(drawing.features):
        db.delete(existing)
    db.flush()

    features: list[ExtractedFeature] = []
    for item in document.features:
        feature = _feature_from_schema(drawing.id, item)
        db.add(feature)
        features.append(feature)
    db.flush()
    return features


def _feature_from_schema(drawing_id: int, item: ExtractedFeatureIn) -> ExtractedFeature:
    feature = ExtractedFeature(
        drawing_id=drawing_id,
        feature_key=item.id,
        characteristic=item.characteristic,
        feature_type=item.feature_type,
        nominal=item.nominal,
        unit=item.unit,
        tolerance_plus=item.tolerance_plus,
        tolerance_minus=item.tolerance_minus,
        tolerance_type=item.tolerance_type,
        gdnt_symbol=item.gdnt_symbol,
        gdnt_value=item.gdnt_value,
        datums=item.datums,
        is_ctq=item.is_ctq,
        confidence=item.confidence,
        notes=item.notes,
        raw_json=item.model_dump(),
        material_condition=item.material_condition,
        is_reference=item.is_reference,
        sheet=item.sheet,
        thread_internal=item.thread_internal,
        angle_method=item.angle_method,
    )
    if is_reference_feature(feature):
        feature.is_reference = True
    return feature


def sample_plan_for(feature: ExtractedFeature) -> tuple[str, str, str]:
    if is_reference_feature(feature):
        return (
            "Info only",
            "As required",
            "Record the reference value for information. Do not accept or reject the part on this characteristic.",
        )
    if feature.is_ctq:
        return (
            "100%",
            "Each piece",
            "Stop the line, quarantine the lot, notify Quality, and re-inspect 100% after containment.",
        )
    return (
        "AQL 1.0 / Level II",
        "Each lot",
        "Hold the lot, increase sampling to tightened inspection, and notify the process owner.",
    )


def extract_if_needed(db: Session, drawing: Drawing, force: bool = False) -> Drawing:
    if not force and drawing.extraction_json and drawing.features:
        return drawing
    previews = ensure_previews(drawing)
    extraction, mode, fallback, reason = extract_drawing(
        Path(drawing.stored_path),
        drawing.original_filename,
        drawing.file_hash,
        preview_paths=previews,
    )
    drawing.vision_mode_used = mode
    drawing.vision_fallback = fallback
    drawing.vision_fallback_reason = reason
    persist_extraction(db, drawing, extraction)
    db.flush()
    return drawing


def rebuild_plan(db: Session, drawing: Drawing, reextract: bool = False) -> Drawing:
    for finding in list(drawing.findings):
        db.delete(finding)
    for item in list(drawing.plan_items):
        db.delete(item)
    db.flush()

    extract_if_needed(db, drawing, force=reextract)
    db.refresh(drawing)

    gages = db.query(Gage).all()
    gage_by_id = {g.id: g for g in gages}
    features = (
        db.query(ExtractedFeature)
        .filter(ExtractedFeature.drawing_id == drawing.id)
        .order_by(ExtractedFeature.id)
        .all()
    )

    for index, feature in enumerate(features, start=1):
        match = match_feature(feature, gages)
        selected = gage_by_id.get(match.selected.gage_id) if match.selected else None
        sample_size, frequency, reaction = sample_plan_for(feature)
        method = "Unassigned"
        if selected:
            method = f"{selected.name} ({selected.gage_id})"

        item = ControlPlanItem(
            drawing_id=drawing.id,
            feature_id=feature.id,
            item_number=index,
            characteristic=feature.characteristic,
            nominal=feature.nominal,
            unit=feature.unit,
            tolerance_display=format_tolerance(feature),
            gdnt_display=format_gdnt(feature),
            is_ctq=feature.is_ctq,
            method_gage=method,
            selected_gage_id=selected.id if selected else None,
            match_rationale=match.rationale,
            match_candidates=[c.model_dump() for c in match.candidates],
            sample_size=sample_size,
            sample_frequency=frequency,
            reaction_plan=reaction,
            confidence=feature.confidence,
            sheet=feature.sheet,
            is_reference=bool(feature.is_reference),
            material_condition=feature.material_condition,
        )
        db.add(item)
        db.flush()

        ctx = RuleContext(
            feature=feature,
            match=match,
            selected_gage=selected,
            drawing_units=drawing.units or feature.unit,
            sample_size=sample_size,
            sample_frequency=frequency,
            all_gages=gages,
            drawing_page_count=drawing.page_count or 1,
        )
        outcomes = evaluate_feature(ctx)
        needs_review = requires_human_review(outcomes)
        item.requires_review = needs_review
        item.review_status = "pending_review" if needs_review else "auto_approved"

        for outcome in outcomes:
            db.add(
                RuleFinding(
                    drawing_id=drawing.id,
                    plan_item_id=item.id,
                    feature_id=feature.id,
                    rule_id=outcome.rule_id,
                    rule_name=outcome.rule_name,
                    result=outcome.result,
                    severity=outcome.severity,
                    message=outcome.message,
                    requires_review=outcome.requires_review,
                    details=outcome.details,
                )
            )

    pending = (
        db.query(ControlPlanItem)
        .filter(
            ControlPlanItem.drawing_id == drawing.id,
            ControlPlanItem.review_status == "pending_review",
        )
        .count()
    )
    drawing.status = "in_review" if pending else "approved"
    db.flush()
    return drawing


def drawing_export_ready(db: Session, drawing_id: int) -> bool:
    pending = (
        db.query(ControlPlanItem)
        .filter(
            ControlPlanItem.drawing_id == drawing_id,
            ControlPlanItem.review_status == "pending_review",
        )
        .count()
    )
    rejected = (
        db.query(ControlPlanItem)
        .filter(
            ControlPlanItem.drawing_id == drawing_id,
            ControlPlanItem.review_status == "rejected",
        )
        .count()
    )
    total = db.query(ControlPlanItem).filter(ControlPlanItem.drawing_id == drawing_id).count()
    return total > 0 and pending == 0 and rejected == 0


def load_plan_items(db: Session, drawing_id: int) -> list[ControlPlanItem]:
    return (
        db.query(ControlPlanItem)
        .options(
            selectinload(ControlPlanItem.findings),
            selectinload(ControlPlanItem.selected_gage),
            selectinload(ControlPlanItem.feature),
        )
        .filter(ControlPlanItem.drawing_id == drawing_id)
        .order_by(ControlPlanItem.item_number)
        .all()
    )
