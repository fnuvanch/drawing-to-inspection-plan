export type DrawingStatus =
  | "uploaded"
  | "extracted"
  | "processed"
  | "in_review"
  | "approved"
  | "rejected";

export type ReviewStatus = "auto_approved" | "pending_review" | "approved" | "rejected";

export type RuleResult = "pass" | "fail" | "warn";

export type Severity = "info" | "warning" | "error" | "critical";

export type GageStatus = "available" | "cal_overdue" | "in_use";

export type GageType =
  | "micrometer"
  | "caliper"
  | "pin_gage"
  | "cmm"
  | "height_gage"
  | "bore_gage"
  | "thread_plug"
  | "thread_ring"
  | "sine_bar"
  | "protractor";

export type UserRole = "quality_engineer" | "admin";

export interface Health {
  status: string;
  vision_mode: string;
  live_vision_available: boolean;
  llm_available?: boolean;
  database: string;
  gage_count: number;
  drawing_count?: number;
  cal_overdue_count?: number;
  last_processed_at?: string | null;
}

export interface FloorPlanItem {
  item_number: number;
  characteristic: string;
  nominal: number | null;
  unit: string;
  tolerance_display: string;
  method_gage: string;
  sample_size: string;
  sample_frequency: string;
  is_ctq: boolean;
  sheet: number | null;
}

export interface FloorPlan {
  drawing_id: number;
  part_number: string | null;
  drawing_rev: string | null;
  title: string | null;
  export_ready: boolean;
  released?: boolean;
  pending_review_count: number;
  items: FloorPlanItem[];
}

export interface FloorGage {
  gage_id: string;
  name: string;
  gage_type: string;
  units: string;
  range_min: number;
  range_max: number;
  location: string;
  status: string;
}

export interface FloorInspection {
  id: number;
  drawing_id: number | null;
  part_number: string;
  serial: string;
  work_center: string;
  qty_inspected: number;
  defect_count: number;
  inspector_name: string;
  photo_name: string | null;
  photo_id: number | null;
  photo_url: string | null;
  notes: string | null;
  created_at: string | null;
}

export interface FloorPhoto {
  id: number;
  original_filename: string;
  content_type: string;
  byte_size: number;
  url: string;
}

export interface FloorAskResult {
  answer: string;
  provenance: string;
  latency_ms: number;
  thread_id: string;
  messages: FloorChatMessage[];
}

export interface FloorChatMessage {
  id: number;
  thread_id: string;
  role: string;
  body: string;
  provenance: string | null;
  channel: string;
  sender: string | null;
  created_at: string | null;
}

export type DefectBucket = "0" | "1" | "2" | "3+";

export function defectBucketValue(bucket: DefectBucket): number {
  switch (bucket) {
    case "0":
      return 0;
    case "1":
      return 1;
    case "2":
      return 2;
    case "3+":
      return 3;
    default: {
      const _exhaustive: never = bucket;
      return _exhaustive;
    }
  }
}

export interface User {
  id: number;
  username: string;
  display_name: string;
  role: string;
  is_active: boolean;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface Drawing {
  id: number;
  filename: string;
  original_filename: string;
  content_type: string;
  file_hash: string;
  part_number: string | null;
  drawing_rev: string | null;
  title: string | null;
  units: string | null;
  status: string;
  vision_mode_used: string | null;
  vision_fallback: boolean;
  vision_fallback_reason: string | null;
  page_count: number;
  preview_paths: string[];
  created_at: string | null;
  updated_at: string | null;
  feature_count: number;
  pending_review_count: number;
  plan_item_count: number;
}

export interface ExtractedFeature {
  id: number;
  drawing_id: number;
  feature_key: string;
  characteristic: string;
  feature_type: string;
  nominal: number | null;
  unit: string;
  tolerance_plus: number | null;
  tolerance_minus: number | null;
  tolerance_type: string | null;
  gdnt_symbol: string | null;
  gdnt_value: number | null;
  datums: string[] | null;
  is_ctq: boolean;
  confidence: number;
  notes: string | null;
  material_condition: string | null;
  is_reference: boolean;
  sheet: number | null;
  thread_internal: boolean | null;
  angle_method: string | null;
}

export interface DrawingDetail extends Drawing {
  extraction_json: Record<string, unknown> | null;
  features: ExtractedFeature[];
}

export interface Gage {
  id: number;
  gage_id: string;
  name: string;
  gage_type: string;
  units: string;
  range_min: number;
  range_max: number;
  resolution: number;
  uncertainty: number;
  calibration_due: string | null;
  location: string;
  status: string;
  notes: string | null;
}

export interface GageImportResult {
  imported: number;
  updated: number;
  replaced: boolean;
  gage_count: number;
  errors: string[];
}

export interface RuleFinding {
  id: number;
  drawing_id: number;
  plan_item_id: number | null;
  feature_id: number | null;
  rule_id: string;
  rule_name: string;
  result: string;
  severity: string;
  message: string;
  requires_review: boolean;
  details: Record<string, unknown> | null;
}

export interface GageCandidate {
  gage_id: number;
  asset_id: string;
  name: string;
  gage_type: string;
  score: number;
  covers_range: boolean;
  passes_ten_to_one: boolean;
  rationale: string;
}

export interface ControlPlanItem {
  id: number;
  drawing_id: number;
  feature_id: number;
  item_number: number;
  characteristic: string;
  nominal: number | null;
  unit: string;
  tolerance_display: string;
  gdnt_display: string;
  is_ctq: boolean;
  method_gage: string;
  selected_gage_id: number | null;
  match_rationale: string | null;
  match_candidates: GageCandidate[] | null;
  sample_size: string;
  sample_frequency: string;
  reaction_plan: string;
  review_status: string;
  requires_review: boolean;
  confidence: number;
  sheet: number | null;
  is_reference: boolean;
  material_condition: string | null;
  findings: RuleFinding[];
  selected_gage: Gage | null;
}

export interface ReviewQueueItem extends ControlPlanItem {
  drawing_filename: string;
  part_number: string | null;
  drawing_rev: string | null;
}

export interface ControlPlan {
  drawing: Drawing;
  items: ControlPlanItem[];
  findings: RuleFinding[];
  export_ready: boolean;
  flags_cleared: boolean;
  released: boolean;
  released_by: string | null;
  released_at: string | null;
  pending_review_count: number;
  approved_count: number;
  rejected_count: number;
  auto_approved_count: number;
}

export interface ViewInterpretResult {
  status: string;
  ctq: boolean;
  nist: boolean;
  cal_overdue: boolean;
  low_confidence: boolean;
  sheet: number | null;
  drawing: string | null;
  rule: string | null;
  search: string | null;
  sort_flags_desc: boolean;
  group_by: string;
  source: string;
  note: string;
}

export function displaySheet(sheet: number | null | undefined): string {
  return String(sheet && sheet > 0 ? sheet : 1);
}

export interface ProcessResult {
  drawing: DrawingDetail;
  plan: ControlPlan;
}

export interface RuleCatalogItem {
  rule_id: string;
  name: string;
  description: string;
  default_severity: string;
}

export function drawingStatusLabel(status: string): string {
  const value = status as DrawingStatus;
  switch (value) {
    case "uploaded":
      return "Uploaded";
    case "extracted":
      return "Extracted";
    case "processed":
      return "Processed";
    case "in_review":
      return "In review";
    case "approved":
      return "Approved";
    case "rejected":
      return "Rejected";
    default: {
      const _exhaustive: never = value;
      return _exhaustive;
    }
  }
}

export function reviewStatusLabel(status: string): string {
  const value = status as ReviewStatus;
  switch (value) {
    case "auto_approved":
      return "Auto-approved";
    case "pending_review":
      return "Pending review";
    case "approved":
      return "Approved";
    case "rejected":
      return "Rejected";
    default: {
      const _exhaustive: never = value;
      return _exhaustive;
    }
  }
}

export function ruleResultLabel(result: string): string {
  const value = result as RuleResult;
  switch (value) {
    case "pass":
      return "Pass";
    case "fail":
      return "Fail";
    case "warn":
      return "Warn";
    default: {
      const _exhaustive: never = value;
      return _exhaustive;
    }
  }
}

export function gageStatusLabel(status: string): string {
  const value = status as GageStatus;
  switch (value) {
    case "available":
      return "Available";
    case "cal_overdue":
      return "Cal overdue";
    case "in_use":
      return "In use";
    default: {
      const _exhaustive: never = value;
      return _exhaustive;
    }
  }
}

export function gageTypeLabel(gageType: string): string {
  const value = gageType as GageType;
  switch (value) {
    case "micrometer":
      return "Micrometer";
    case "caliper":
      return "Caliper";
    case "pin_gage":
      return "Pin gage";
    case "cmm":
      return "CMM";
    case "height_gage":
      return "Height gage";
    case "bore_gage":
      return "Bore gage";
    case "thread_plug":
      return "Thread plug";
    case "thread_ring":
      return "Thread ring";
    case "sine_bar":
      return "Sine bar";
    case "protractor":
      return "Protractor";
    default: {
      const _exhaustive: never = value;
      return _exhaustive;
    }
  }
}

export function userRoleLabel(role: string): string {
  const value = role as UserRole;
  switch (value) {
    case "quality_engineer":
      return "Quality engineer";
    case "admin":
      return "Gage admin";
    default: {
      const _exhaustive: never = value;
      return _exhaustive;
    }
  }
}
