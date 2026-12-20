"""Deterministic shop rules for inspection control plan validation."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Callable, Optional

from app.models import ExtractedFeature, Gage
from app.schemas import GageMatchResult, RuleCatalogItem
from app.services.tolerance import (
    ANGLE_GAGE_TYPES,
    LINEAR_ONLY_GAGE_TYPES,
    VALID_MATERIAL_CONDITIONS,
    format_tolerance,
    is_angular_feature,
    is_gdnt_feature,
    is_hole_feature,
    is_position_or_profile,
    is_reference_feature,
    is_thread_feature,
    is_tight_hole,
    normalize_material_condition,
    plus_minus_magnitudes,
    thread_is_internal,
    tolerance_band,
)
from app.services.units import convert_length, is_angular_unit, normalize_unit, units_compatible


CONFIDENCE_THRESHOLD = 0.75


@dataclass
class RuleContext:
    feature: ExtractedFeature
    match: GageMatchResult
    selected_gage: Optional[Gage]
    drawing_units: str
    sample_size: str
    sample_frequency: str
    all_gages: list[Gage] = field(default_factory=list)
    drawing_page_count: int = 1


@dataclass
class RuleOutcome:
    rule_id: str
    rule_name: str
    result: str
    severity: str
    message: str
    requires_review: bool
    details: dict[str, Any] = field(default_factory=dict)


RuleFn = Callable[[RuleContext], RuleOutcome]


def _pass(rule_id: str, name: str, message: str, **details: Any) -> RuleOutcome:
    return RuleOutcome(rule_id, name, "pass", "info", message, False, details)


def _fail(
    rule_id: str,
    name: str,
    message: str,
    severity: str = "error",
    review: bool = True,
    **details: Any,
) -> RuleOutcome:
    return RuleOutcome(rule_id, name, "fail", severity, message, review, details)


def _warn(
    rule_id: str,
    name: str,
    message: str,
    review: bool = True,
    **details: Any,
) -> RuleOutcome:
    return RuleOutcome(rule_id, name, "warn", "warning", message, review, details)


def rule_low_confidence(ctx: RuleContext) -> RuleOutcome:
    rid, name = "LOW_CONFIDENCE_EXTRACTION", "Low confidence extraction"
    conf = ctx.feature.confidence
    if conf < CONFIDENCE_THRESHOLD:
        return _fail(
            rid,
            name,
            f"Extraction confidence {conf:.2f} is below {CONFIDENCE_THRESHOLD:.2f}; quality engineer review required.",
            severity="warning",
            confidence=conf,
        )
    return _pass(rid, name, f"Extraction confidence {conf:.2f} meets the {CONFIDENCE_THRESHOLD:.2f} threshold.", confidence=conf)


def rule_missing_tolerance(ctx: RuleContext) -> RuleOutcome:
    rid, name = "MISSING_TOLERANCE", "Missing tolerance"
    feature = ctx.feature
    if is_reference_feature(feature):
        return _pass(rid, name, f"{feature.characteristic} is a reference dimension; a size tolerance is not required.")
    has_size_tol = feature.tolerance_plus is not None or feature.tolerance_minus is not None
    has_gdnt = feature.gdnt_value is not None
    if not has_size_tol and not has_gdnt:
        return _fail(
            rid,
            name,
            f"{feature.characteristic} has a nominal value but no size tolerance or GD&T zone.",
        )
    return _pass(rid, name, f"{feature.characteristic} includes a tolerance or GD&T zone.")


def rule_ctq_capable_gage(ctx: RuleContext) -> RuleOutcome:
    rid, name = "CTQ_REQUIRES_CAPABLE_GAGE", "CTQ requires capable gage"
    if is_reference_feature(ctx.feature):
        return _pass(rid, name, "Reference dimensions are informational and are not treated as CTQ accept/reject.")
    if not ctx.feature.is_ctq:
        return _pass(rid, name, "Characteristic is not CTQ.")
    if ctx.selected_gage is None:
        return _fail(rid, name, "CTQ characteristic has no matched gage.", severity="critical")
    if not ctx.match.ten_to_one_ok:
        return _fail(
            rid,
            name,
            f"CTQ characteristic matched to {ctx.selected_gage.gage_id}, but the gage fails the 10:1 capability rule.",
            severity="critical",
            gage=ctx.selected_gage.gage_id,
        )
    if ctx.selected_gage.status != "available":
        return _fail(
            rid,
            name,
            f"CTQ characteristic is assigned {ctx.selected_gage.gage_id}, which is not available ({ctx.selected_gage.status}).",
            severity="critical",
        )
    return _pass(rid, name, f"CTQ characteristic has capable gage {ctx.selected_gage.gage_id}.")


def rule_gage_range(ctx: RuleContext) -> RuleOutcome:
    rid, name = "GAGE_RANGE_COVERAGE", "Gage range coverage"
    if ctx.selected_gage is None:
        return _fail(rid, name, "No gage selected, so range coverage cannot be confirmed.")
    if is_angular_feature(ctx.feature):
        if ctx.selected_gage.gage_type in ANGLE_GAGE_TYPES and ctx.match.range_ok:
            return _pass(
                rid,
                name,
                f"Angle method {ctx.selected_gage.gage_id} covers {ctx.feature.nominal} deg.",
            )
        return _fail(
            rid,
            name,
            (
                f"Angular characteristic needs a sine bar, protractor, or CMM. "
                f"Currently assigned {ctx.selected_gage.gage_id} ({ctx.selected_gage.gage_type})."
            ),
        )
    if ctx.feature.nominal is None:
        if ctx.selected_gage.gage_type == "cmm":
            return _pass(rid, name, "GD&T characteristic without a linear nominal is covered by CMM.")
        return _warn(rid, name, "Characteristic has no nominal size; confirm the selected method covers the feature.")
    if not ctx.match.range_ok:
        return _fail(
            rid,
            name,
            (
                f"Selected gage {ctx.selected_gage.gage_id} range "
                f"{ctx.selected_gage.range_min}–{ctx.selected_gage.range_max} {ctx.selected_gage.units} "
                f"does not cover nominal {ctx.feature.nominal} {ctx.feature.unit}."
            ),
        )
    return _pass(
        rid,
        name,
        f"Gage {ctx.selected_gage.gage_id} covers nominal {ctx.feature.nominal} {ctx.feature.unit}.",
    )


def rule_ten_to_one(ctx: RuleContext) -> RuleOutcome:
    rid, name = "TEN_TO_ONE_RULE", "Ten-to-one gage capability"
    if is_reference_feature(ctx.feature):
        return _pass(rid, name, "Reference dimensions are not accept/reject; 10:1 capability is not applied.")
    band = tolerance_band(ctx.feature)
    if band is None:
        return _warn(rid, name, "Tolerance band is unknown, so 10:1 capability cannot be computed.")
    if ctx.selected_gage is None:
        return _fail(rid, name, "No gage selected for 10:1 evaluation.")
    if is_angular_feature(ctx.feature):
        if ctx.selected_gage.gage_type == "cmm" or ctx.match.ten_to_one_ok:
            return _pass(
                rid,
                name,
                f"Angular 10:1 evaluated in degrees against {ctx.selected_gage.gage_id}.",
                band=band,
            )
        return _fail(
            rid,
            name,
            (
                f"Angular characteristic cannot use linear gage resolution for 10:1. "
                f"{ctx.selected_gage.gage_id} ({ctx.selected_gage.gage_type}) is not a capable angle method."
            ),
            band=band,
        )
    band_g = convert_length(band, ctx.feature.unit, ctx.selected_gage.units)
    limit = band_g * 0.10
    res_ok = ctx.selected_gage.resolution <= limit + 1e-12
    unc_ok = ctx.selected_gage.uncertainty <= limit + 1e-12
    if res_ok and unc_ok:
        return _pass(
            rid,
            name,
            (
                f"Gage {ctx.selected_gage.gage_id} resolution {ctx.selected_gage.resolution} and "
                f"uncertainty {ctx.selected_gage.uncertainty} {ctx.selected_gage.units} are within 10% of band {band_g:.5f}."
            ),
            band=band_g,
            limit=limit,
        )
    return _fail(
        rid,
        name,
        (
            f"Gage {ctx.selected_gage.gage_id} resolution {ctx.selected_gage.resolution} / "
            f"uncertainty {ctx.selected_gage.uncertainty} {ctx.selected_gage.units} exceeds 10% of "
            f"tolerance band {band_g:.5f} (limit {limit:.5f})."
        ),
        band=band_g,
        limit=limit,
    )


def rule_gdnt_position_cmm(ctx: RuleContext) -> RuleOutcome:
    rid, name = "GDNT_POSITION_NEEDS_CMM", "GD&T position/profile needs CMM"
    if not is_position_or_profile(ctx.feature):
        return _pass(rid, name, "Characteristic is not a position or profile callout.")
    if ctx.selected_gage is None:
        return _fail(rid, name, "Position/profile characteristic has no gage; CMM is required.")
    if ctx.selected_gage.gage_type == "cmm":
        return _pass(rid, name, f"Position/profile is assigned to CMM {ctx.selected_gage.gage_id}.")
    return _fail(
        rid,
        name,
        (
            f"True position/profile should be inspected on a CMM unless justified. "
            f"Currently assigned {ctx.selected_gage.gage_id} ({ctx.selected_gage.gage_type})."
        ),
        severity="error",
    )


def rule_pin_gage_for_holes(ctx: RuleContext) -> RuleOutcome:
    rid, name = "PIN_GAGE_FOR_HOLES", "Pin gage for tight holes"
    if is_thread_feature(ctx.feature):
        return _pass(rid, name, "Thread features use thread gages, not pin-gage hole rules.")
    if not is_hole_feature(ctx.feature):
        return _pass(rid, name, "Characteristic is not a hole.")
    if not is_tight_hole(ctx.feature):
        return _pass(rid, name, "Hole tolerance band is not tight enough to require a pin gage.")
    if ctx.selected_gage is None:
        return _fail(rid, name, "Tight hole has no gage; pin gage or CMM is required.")
    if ctx.selected_gage.gage_type in {"pin_gage", "cmm", "bore_gage"}:
        return _pass(
            rid,
            name,
            f"Tight hole is assigned {ctx.selected_gage.gage_type} {ctx.selected_gage.gage_id}.",
        )
    return _fail(
        rid,
        name,
        (
            f"Hole with tight size tolerance should prefer a pin gage or CMM. "
            f"Currently assigned {ctx.selected_gage.gage_id} ({ctx.selected_gage.gage_type})."
        ),
    )


def rule_datum_reference(ctx: RuleContext) -> RuleOutcome:
    rid, name = "DATUM_REFERENCE_PRESENT", "Datum reference present"
    if not is_gdnt_feature(ctx.feature):
        return _pass(rid, name, "Characteristic is not GD&T.")
    needs_datum = is_position_or_profile(ctx.feature) or any(
        token in f"{ctx.feature.gdnt_symbol or ''} {ctx.feature.feature_type or ''}".lower()
        for token in ("perpendicular", "parallel", "angular", "runout", "concentric")
    )
    if not needs_datum:
        return _pass(rid, name, "GD&T callout does not require a datum reference.")
    datums = ctx.feature.datums or []
    if not datums:
        return _fail(
            rid,
            name,
            f"{ctx.feature.characteristic} is a GD&T callout that requires datum references, but none were extracted.",
        )
    return _pass(rid, name, f"Datum references present: {', '.join(datums)}.")


def rule_units_consistent(ctx: RuleContext) -> RuleOutcome:
    rid, name = "UNITS_CONSISTENT", "Units consistent"
    drawing_u = normalize_unit(ctx.drawing_units)
    feature_u = normalize_unit(ctx.feature.unit)
    if is_angular_feature(ctx.feature):
        if feature_u != "deg":
            return _fail(rid, name, f"Angular characteristic must use degrees, not {feature_u}.")
        if ctx.selected_gage is None:
            return _pass(rid, name, "Angular feature is in degrees; no gage selected.")
        if ctx.selected_gage.gage_type == "cmm" or is_angular_unit(ctx.selected_gage.units):
            return _pass(rid, name, "Angular units are degrees; selected method can measure angles.")
        return _fail(
            rid,
            name,
            (
                f"Angular feature is in degrees while gage {ctx.selected_gage.gage_id} "
                f"is a linear {ctx.selected_gage.units} tool."
            ),
        )
    if drawing_u != feature_u:
        return _fail(
            rid,
            name,
            f"Feature units ({feature_u}) do not match drawing units ({drawing_u}).",
        )
    if ctx.selected_gage is None:
        return _pass(rid, name, "Drawing and feature units match; no gage selected.")
    gage_u = normalize_unit(ctx.selected_gage.units)
    if units_compatible(feature_u, gage_u):
        return _pass(rid, name, f"Feature, drawing, and gage units are {feature_u}.")
    converted = None
    if ctx.feature.nominal is not None:
        converted = convert_length(ctx.feature.nominal, feature_u, gage_u)
    return _warn(
        rid,
        name,
        (
            f"Feature is in {feature_u} while gage {ctx.selected_gage.gage_id} is in {gage_u}. "
            f"Values were converted for matching"
            + (f" (nominal {converted:.4f} {gage_u})" if converted is not None else "")
            + "; confirm the inspector uses the converted units."
        ),
        review=True,
        converted_nominal=converted,
    )


def rule_bilateral_unilateral(ctx: RuleContext) -> RuleOutcome:
    rid, name = "BILATERAL_VS_UNILATERAL", "Bilateral vs unilateral sanity"
    feature = ctx.feature
    if is_reference_feature(feature):
        return _pass(rid, name, "Reference dimensions do not carry bilateral/unilateral accept limits.")
    plus, minus = plus_minus_magnitudes(feature)
    ttype = (feature.tolerance_type or "").lower()
    if plus is None and minus is None:
        return _pass(rid, name, "No size tolerance signs to sanity-check.")
    if feature.tolerance_plus is not None and feature.tolerance_plus < 0:
        return _fail(rid, name, "Plus tolerance is negative; plus limit should be zero or positive.")
    if feature.tolerance_minus is not None and feature.tolerance_minus > 0 and ttype != "limit":
        if ttype == "bilateral" or ttype == "unilateral":
            return _warn(
                rid,
                name,
                "Minus tolerance is stored as a positive number; confirm the drawing uses + / - notation.",
                review=True,
            )
    if ttype == "bilateral" and plus is not None and minus is not None and abs(plus - minus) > 1e-9:
        return _warn(
            rid,
            name,
            f"Tolerance is marked bilateral but plus ({plus}) and minus ({minus}) magnitudes differ ({format_tolerance(feature)}).",
        )
    if ttype == "unilateral" and plus is not None and minus is not None and plus > 0 and minus > 0:
        return _fail(
            rid,
            name,
            "Tolerance is marked unilateral but both plus and minus limits are non-zero.",
        )
    if plus == 0 and minus == 0:
        return _fail(rid, name, "Both plus and minus tolerances are zero; the characteristic is not inspectable as written.")
    return _pass(rid, name, f"Tolerance notation is consistent ({format_tolerance(feature)}).")


def rule_ctq_sample_plan(ctx: RuleContext) -> RuleOutcome:
    rid, name = "CRITICAL_CHARACTERISTIC_SAMPLE_PLAN", "CTQ sample plan"
    if is_reference_feature(ctx.feature):
        return _pass(rid, name, "Reference dimensions use an informational sample plan, not CTQ 100% accept/reject.")
    size = (ctx.sample_size or "").strip().lower()
    freq = (ctx.sample_frequency or "").strip().lower()
    if ctx.feature.is_ctq:
        tight = size in {"100%", "100", "all"} or "100%" in size or freq in {"100%", "each piece", "every piece"}
        if not tight:
            return _fail(
                rid,
                name,
                f"CTQ characteristic must use 100% inspection or an equivalently tight plan; current plan is '{ctx.sample_size}' / '{ctx.sample_frequency}'.",
                severity="critical",
            )
        return _pass(rid, name, "CTQ characteristic uses a 100% / each-piece sample plan.")
    if size in {"100%", "100"} and "aql" not in freq:
        return _warn(
            rid,
            name,
            "Non-CTQ characteristic is on 100% inspection; AQL sampling is the shop default unless justified.",
            review=False,
        )
    return _pass(rid, name, f"Non-CTQ sample plan is '{ctx.sample_size}' / '{ctx.sample_frequency}'.")


def rule_no_gage(ctx: RuleContext) -> RuleOutcome:
    rid, name = "NO_GAGE_AVAILABLE", "No gage available"
    if is_angular_feature(ctx.feature):
        covering = [g.gage_id for g in ctx.all_gages if g.gage_type in ANGLE_GAGE_TYPES]
        if ctx.selected_gage is None or not covering:
            return _fail(
                rid,
                name,
                f"No sine bar, protractor, or CMM is available for angular characteristic {ctx.feature.characteristic}.",
                severity="critical",
            )
        if ctx.selected_gage.status == "cal_overdue":
            return _warn(rid, name, f"Matched gage {ctx.selected_gage.gage_id} is calibration overdue.")
        return _pass(rid, name, "An angle-capable gage is available in inventory.")
    if ctx.selected_gage is None or not ctx.match.range_ok:
        covering = [
            g.gage_id
            for g in ctx.all_gages
            if ctx.feature.nominal is None
            or (
                not is_angular_unit(g.units)
                and g.range_min
                <= convert_length(ctx.feature.nominal, ctx.feature.unit, g.units)
                <= g.range_max
            )
        ]
        if ctx.selected_gage is None or not covering:
            return _fail(
                rid,
                name,
                f"No shop gage covers {ctx.feature.characteristic} (nominal {ctx.feature.nominal} {ctx.feature.unit}).",
                severity="critical",
            )
    if ctx.selected_gage and ctx.selected_gage.status == "cal_overdue":
        return _warn(
            rid,
            name,
            f"Matched gage {ctx.selected_gage.gage_id} is calibration overdue.",
        )
    return _pass(rid, name, "A covering gage is available in inventory.")


def rule_mmc_material_condition(ctx: RuleContext) -> RuleOutcome:
    rid, name = "MMC_MATERIAL_CONDITION", "MMC / LMC / RFS material condition"
    feature = ctx.feature
    raw = getattr(feature, "material_condition", None)
    modifier = normalize_material_condition(raw)
    if not is_gdnt_feature(feature) and not modifier:
        return _pass(rid, name, "Characteristic is not a GD&T callout with a material-condition modifier.")
    if raw and modifier not in VALID_MATERIAL_CONDITIONS:
        return _fail(
            rid,
            name,
            f"Unrecognized material-condition modifier '{raw}'. Use MMC, LMC, or RFS.",
            modifier=raw,
        )
    if not modifier:
        if is_position_or_profile(feature):
            return _warn(
                rid,
                name,
                f"{feature.characteristic} has no MMC/LMC/RFS modifier; RFS is assumed unless the print shows otherwise.",
                review=False,
            )
        return _pass(rid, name, "No material-condition modifier is required for this callout.")
    form_only = any(
        token in f"{feature.gdnt_symbol or ''} {feature.feature_type or ''}".lower()
        for token in ("flatness", "straightness", "circularity", "cylindricity")
    )
    if form_only and modifier in {"MMC", "LMC"}:
        return _fail(
            rid,
            name,
            f"{modifier} does not apply to form controls such as {feature.gdnt_symbol or feature.feature_type}.",
            modifier=modifier,
        )
    if modifier == "MMC":
        return _pass(
            rid,
            name,
            f"{feature.characteristic} is at MMC; bonus tolerance is available as the feature departs from MMC.",
            modifier=modifier,
        )
    if modifier == "LMC":
        return _pass(
            rid,
            name,
            f"{feature.characteristic} is at LMC; bonus tolerance is available as the feature departs from LMC.",
            modifier=modifier,
        )
    return _pass(rid, name, f"{feature.characteristic} is RFS; no bonus tolerance applies.", modifier=modifier)


def rule_angular_units_not_linear(ctx: RuleContext) -> RuleOutcome:
    rid, name = "ANGULAR_UNITS_NOT_LINEAR", "Angular units are not linear"
    if not is_angular_feature(ctx.feature):
        return _pass(rid, name, "Characteristic is not angular.")
    if not is_angular_unit(ctx.feature.unit):
        return _fail(
            rid,
            name,
            f"Angular characteristic is stored in {ctx.feature.unit}; convert the callout to degrees before matching linear gages.",
        )
    if ctx.selected_gage and ctx.selected_gage.gage_type in LINEAR_ONLY_GAGE_TYPES:
        return _fail(
            rid,
            name,
            (
                f"Linear gage rules must not be applied to angles. "
                f"{ctx.selected_gage.gage_id} ({ctx.selected_gage.gage_type}) cannot inspect {ctx.feature.characteristic}."
            ),
        )
    return _pass(rid, name, "Angular characteristic is in degrees and is not matched with linear-only gage rules.")


def rule_angle_measurement_method(ctx: RuleContext) -> RuleOutcome:
    rid, name = "ANGLE_MEASUREMENT_METHOD", "Angle measurement method"
    if not is_angular_feature(ctx.feature):
        return _pass(rid, name, "Characteristic is not angular.")
    method = (getattr(ctx.feature, "angle_method", None) or "").strip().lower()
    allowed = {"sine_bar", "cmm", "protractor"}
    if method and method not in allowed:
        return _fail(rid, name, f"Angle method '{method}' is not sine_bar, cmm, or protractor.")
    if ctx.selected_gage is None:
        return _fail(rid, name, "Angular characteristic has no measurement method assigned.")
    if ctx.selected_gage.gage_type not in ANGLE_GAGE_TYPES:
        return _fail(
            rid,
            name,
            f"Angles must be inspected with a sine bar, CMM, or protractor, not {ctx.selected_gage.gage_type}.",
        )
    if method and ctx.selected_gage.gage_type != method and not (
        method == "cmm" and ctx.selected_gage.gage_type == "cmm"
    ):
        if ctx.selected_gage.gage_type != method:
            return _warn(
                rid,
                name,
                (
                    f"Drawing/extraction requests {method} but the matcher selected "
                    f"{ctx.selected_gage.gage_type} {ctx.selected_gage.gage_id}."
                ),
            )
    label = method or ctx.selected_gage.gage_type
    return _pass(rid, name, f"Angle will be inspected with {label} ({ctx.selected_gage.gage_id}).")


def rule_thread_gage_type(ctx: RuleContext) -> RuleOutcome:
    rid, name = "THREAD_GAGE_TYPE", "Thread ring vs plug gage"
    if not is_thread_feature(ctx.feature):
        return _pass(rid, name, "Characteristic is not a thread.")
    internal = thread_is_internal(ctx.feature)
    if internal is None:
        return _fail(
            rid,
            name,
            f"{ctx.feature.characteristic} is a thread but internal vs external was not identified.",
        )
    expected = "thread_plug" if internal else "thread_ring"
    expected_label = "thread plug gage" if internal else "thread ring gage"
    if ctx.selected_gage is None:
        return _fail(rid, name, f"{'Internal' if internal else 'External'} thread requires a {expected_label}.")
    if ctx.selected_gage.gage_type == expected or ctx.selected_gage.gage_type == "cmm":
        kind = "internal" if internal else "external"
        return _pass(
            rid,
            name,
            f"{kind.capitalize()} thread is assigned {ctx.selected_gage.gage_type} {ctx.selected_gage.gage_id}.",
        )
    return _fail(
        rid,
        name,
        (
            f"{'Internal' if internal else 'External'} thread requires a {expected_label}. "
            f"Currently assigned {ctx.selected_gage.gage_id} ({ctx.selected_gage.gage_type})."
        ),
        expected=expected,
    )


def rule_reference_dimension(ctx: RuleContext) -> RuleOutcome:
    rid, name = "REFERENCE_DIMENSION", "Reference dimension handling"
    if not is_reference_feature(ctx.feature):
        return _pass(rid, name, "Characteristic is not a reference dimension.")
    if ctx.feature.is_ctq:
        return _warn(
            rid,
            name,
            f"{ctx.feature.characteristic} is marked CTQ and reference; reference dims are typically informational only.",
        )
    return _pass(
        rid,
        name,
        f"{ctx.feature.characteristic} is a reference/info dimension and is not accept/reject.",
    )


def rule_sheet_number_present(ctx: RuleContext) -> RuleOutcome:
    rid, name = "SHEET_NUMBER_PRESENT", "Sheet number present"
    sheet = getattr(ctx.feature, "sheet", None)
    pages = ctx.drawing_page_count or 1
    if pages <= 1:
        return _pass(rid, name, "Single-sheet drawing; sheet number is optional.")
    if sheet is None:
        return _fail(
            rid,
            name,
            f"{ctx.feature.characteristic} is on a {pages}-sheet drawing but has no sheet number.",
        )
    if sheet < 1 or sheet > pages:
        return _fail(
            rid,
            name,
            f"Sheet {sheet} is outside the drawing page range 1–{pages}.",
        )
    return _pass(rid, name, f"Characteristic is ballooned on sheet {sheet} of {pages}.")


RULES: list[tuple[str, str, str, str, RuleFn]] = [
    (
        "LOW_CONFIDENCE_EXTRACTION",
        "Low confidence extraction",
        "Flag any extracted characteristic whose vision confidence is below 0.75.",
        "warning",
        rule_low_confidence,
    ),
    (
        "MISSING_TOLERANCE",
        "Missing tolerance",
        "Flag dimensions that have neither a size tolerance nor a GD&T zone. Reference dimensions are exempt.",
        "error",
        rule_missing_tolerance,
    ),
    (
        "CTQ_REQUIRES_CAPABLE_GAGE",
        "CTQ requires capable gage",
        "CTQ characteristics must have a matched, available gage that passes the 10:1 rule.",
        "critical",
        rule_ctq_capable_gage,
    ),
    (
        "GAGE_RANGE_COVERAGE",
        "Gage range coverage",
        "The selected gage min/max range must cover the characteristic nominal. Angles use angle-capable methods.",
        "error",
        rule_gage_range,
    ),
    (
        "TEN_TO_ONE_RULE",
        "Ten-to-one gage capability",
        "Gage resolution and uncertainty must be at most 10% of the total tolerance band. Reference dimensions skip 10:1.",
        "error",
        rule_ten_to_one,
    ),
    (
        "GDNT_POSITION_NEEDS_CMM",
        "GD&T position/profile needs CMM",
        "True position and profile callouts should be inspected on a CMM unless justified.",
        "error",
        rule_gdnt_position_cmm,
    ),
    (
        "PIN_GAGE_FOR_HOLES",
        "Pin gage for tight holes",
        "Hole features with a tight size tolerance should use a pin gage, bore gage, or CMM.",
        "error",
        rule_pin_gage_for_holes,
    ),
    (
        "DATUM_REFERENCE_PRESENT",
        "Datum reference present",
        "GD&T callouts that reference datums must list those datum identifiers.",
        "error",
        rule_datum_reference,
    ),
    (
        "UNITS_CONSISTENT",
        "Units consistent",
        "Drawing, feature, and gage units must match, or a documented conversion must be reviewed. Degrees are not treated as inches or millimetres.",
        "warning",
        rule_units_consistent,
    ),
    (
        "BILATERAL_VS_UNILATERAL",
        "Bilateral vs unilateral sanity",
        "Sanity-check tolerance signs, bilateral symmetry, and unilateral notation.",
        "warning",
        rule_bilateral_unilateral,
    ),
    (
        "CRITICAL_CHARACTERISTIC_SAMPLE_PLAN",
        "CTQ sample plan",
        "CTQ items require 100% or each-piece inspection; non-CTQ items default to AQL sampling.",
        "critical",
        rule_ctq_sample_plan,
    ),
    (
        "NO_GAGE_AVAILABLE",
        "No gage available",
        "Flag characteristics with no covering gage in the shop inventory.",
        "critical",
        rule_no_gage,
    ),
    (
        "MMC_MATERIAL_CONDITION",
        "MMC / LMC / RFS material condition",
        "Recognize MMC, LMC, and RFS modifiers on GD&T. Form controls cannot carry MMC/LMC. Missing modifiers on position default to RFS with a warning.",
        "warning",
        rule_mmc_material_condition,
    ),
    (
        "ANGULAR_UNITS_NOT_LINEAR",
        "Angular units are not linear",
        "Angular characteristics must stay in degrees and must not be evaluated with linear-only gages.",
        "error",
        rule_angular_units_not_linear,
    ),
    (
        "ANGLE_MEASUREMENT_METHOD",
        "Angle measurement method",
        "Angles are inspected with a sine bar, CMM, or protractor.",
        "error",
        rule_angle_measurement_method,
    ),
    (
        "THREAD_GAGE_TYPE",
        "Thread ring vs plug gage",
        "Internal threads use a plug gage; external threads use a ring gage.",
        "error",
        rule_thread_gage_type,
    ),
    (
        "REFERENCE_DIMENSION",
        "Reference dimension handling",
        "Reference dimensions are informational: no missing-tolerance or 10:1 accept/reject.",
        "warning",
        rule_reference_dimension,
    ),
    (
        "SHEET_NUMBER_PRESENT",
        "Sheet number present",
        "Multi-page characteristic lists must carry a sheet number that exists on the drawing.",
        "error",
        rule_sheet_number_present,
    ),
]


def catalog() -> list[RuleCatalogItem]:
    return [
        RuleCatalogItem(rule_id=rid, name=name, description=desc, default_severity=sev)
        for rid, name, desc, sev, _fn in RULES
    ]


def evaluate_feature(ctx: RuleContext) -> list[RuleOutcome]:
    return [fn(ctx) for _rid, _name, _desc, _sev, fn in RULES]


def requires_human_review(outcomes: list[RuleOutcome]) -> bool:
    return any(item.requires_review and item.result in {"fail", "warn"} for item in outcomes)
