export type ViewStatus = "all" | "pending" | "approved" | "rejected";
export type ViewGroup = "none" | "status" | "drawing" | "rule" | "sheet";
export type ViewSource = "local" | "llm";

export interface ParsedView {
  status: ViewStatus;
  ctq: boolean;
  gdt: boolean;
  nist: boolean;
  calOverdue: boolean;
  lowConfidence: boolean;
  sheet: number | null;
  drawing: string | null;
  rule: string | null;
  search: string | null;
  sortFlagsDesc: boolean;
  groupBy: ViewGroup;
  source: ViewSource;
  note: string;
}

const RULE_ALIASES: Array<[string, string]> = [
  ["low confidence", "LOW_CONFIDENCE_EXTRACTION"],
  ["low-confidence", "LOW_CONFIDENCE_EXTRACTION"],
  ["missing tolerance", "MISSING_TOLERANCE"],
  ["missing tol", "MISSING_TOLERANCE"],
  ["ten to one", "TEN_TO_ONE_RULE"],
  ["10:1", "TEN_TO_ONE_RULE"],
  ["10 to 1", "TEN_TO_ONE_RULE"],
  ["no gage", "NO_GAGE_AVAILABLE"],
  ["ctq gage", "CTQ_REQUIRES_CAPABLE_GAGE"],
  ["pin gage", "PIN_GAGE_FOR_HOLES"],
  ["thread gage", "THREAD_GAGE_TYPE"],
  ["sheet number", "SHEET_NUMBER_PRESENT"],
  ["datum", "DATUM_REFERENCE_PRESENT"],
  ["mmc", "MMC_MATERIAL_CONDITION"],
  ["reference dimension", "REFERENCE_DIMENSION"],
];

function containsAny(text: string, phrases: string[]): boolean {
  return phrases.some((phrase) => text.includes(phrase));
}

export function emptyView(note = "Showing all records"): ParsedView {
  return {
    status: "all",
    ctq: false,
    gdt: false,
    nist: false,
    calOverdue: false,
    lowConfidence: false,
    sheet: null,
    drawing: null,
    rule: null,
    search: null,
    sortFlagsDesc: false,
    groupBy: "none",
    source: "local",
    note,
  };
}

export function hasActiveFilters(view: ParsedView | null): boolean {
  if (!view) return false;
  return Boolean(
    view.status !== "all" ||
      view.ctq ||
      view.gdt ||
      view.nist ||
      view.calOverdue ||
      view.lowConfidence ||
      view.sheet !== null ||
      view.drawing ||
      view.rule ||
      view.search ||
      view.sortFlagsDesc ||
      view.groupBy !== "none",
  );
}

export function parsePlainEnglish(input: string): ParsedView {
  const raw = input.trim();
  const text = raw.toLowerCase();
  if (!text || ["all", "show all", "reset", "clear", "full view", "everything"].includes(text)) {
    return emptyView("Showing the full view");
  }

  const parsed = emptyView("");
  const notes: string[] = [];

  if (containsAny(text, ["ctq", "critical to quality", "critical characteristic", "critical", "key characteristic"])) {
    parsed.ctq = true;
    notes.push("CTQ / critical");
  }
  if (containsAny(text, ["gd&t", "gdt", "true position", "perpendicularity", "flatness", "profile", "concentricity", "runout"])) {
    parsed.gdt = true;
    notes.push("GD&T callouts");
  }
  if (containsAny(text, ["nist", "ctc-0", "ctc 0", "ctc0"])) {
    parsed.nist = true;
    notes.push("NIST drawings");
  }
  if (
    containsAny(text, [
      "cal overdue",
      "calibration overdue",
      "overdue gage",
      "overdue gages",
      "cal due",
      "out of cal",
      "past due calibration",
    ]) ||
    (text.includes("cal") && text.includes("overdue"))
  ) {
    parsed.calOverdue = true;
    notes.push("calibration-overdue gages");
  }
  if (containsAny(text, ["low confidence", "low-confidence", "uncertain extraction", "below threshold", "confidence flag"])) {
    parsed.lowConfidence = true;
    notes.push("low-confidence extraction");
  }

  const sheetMatch = text.match(/\b(?:sheet|page)\s*(\d+)\b/);
  if (sheetMatch) {
    parsed.sheet = Number(sheetMatch[1]);
    notes.push(`sheet ${parsed.sheet}`);
  }

  if (containsAny(text, ["approved plans", "approved", "released", "signed off", "sign-off complete"])) {
    parsed.status = "approved";
    notes.push("approved or released");
  } else if (containsAny(text, ["rejected", "reject"])) {
    parsed.status = "rejected";
    notes.push("rejected");
  } else if (containsAny(text, ["pending", "flag", "flags", "review", "waiting", "queue", "open flags"])) {
    parsed.status = "pending";
    notes.push("open flags");
  }

  for (const [alias, ruleId] of RULE_ALIASES) {
    if (text.includes(alias)) {
      parsed.rule = ruleId;
      notes.push(ruleId);
      break;
    }
  }
  const ruleIdMatch = raw.match(/\b([A-Z][A-Z0-9_]{4,})\b/);
  if (!parsed.rule && ruleIdMatch) {
    parsed.rule = ruleIdMatch[1];
    notes.push(parsed.rule);
  }

  const drawingMatch = text.match(/\b(?:drawing|part|plan)\s+([a-z0-9][a-z0-9._-]{1,32})\b/);
  if (drawingMatch) {
    parsed.drawing = drawingMatch[1];
    notes.push(`drawing ${parsed.drawing}`);
  } else if (parsed.nist) {
    parsed.drawing = "nist";
  }

  if (containsAny(text, ["sort by flags", "most flags", "flags first", "sort flags"])) {
    parsed.sortFlagsDesc = true;
    notes.push("sorted by flags");
  } else if (parsed.status === "pending" && text.includes("flag")) {
    parsed.sortFlagsDesc = true;
  }

  if (text.includes("group by status") || text.includes("grouped by status")) parsed.groupBy = "status";
  else if (text.includes("group by drawing") || text.includes("grouped by drawing") || text.includes("group by part")) {
    parsed.groupBy = "drawing";
  } else if (text.includes("group by rule") || text.includes("grouped by rule")) parsed.groupBy = "rule";
  else if (text.includes("group by sheet") || text.includes("grouped by sheet")) parsed.groupBy = "sheet";
  if (parsed.groupBy !== "none") notes.push(`grouped by ${parsed.groupBy}`);

  if (!hasActiveFilters(parsed)) {
    parsed.search = text;
    parsed.note = `Filtered by “${raw}” (local parser).`;
    return parsed;
  }
  parsed.note = `Applied: ${notes.join(", ")}.`;
  return parsed;
}

export function parsedViewFromApi(
  payload: {
    status?: string;
    ctq?: boolean;
    nist?: boolean;
    cal_overdue?: boolean;
    low_confidence?: boolean;
    sheet?: number | null;
    drawing?: string | null;
    rule?: string | null;
    search?: string | null;
    sort_flags_desc?: boolean;
    group_by?: string;
    source?: string;
    note?: string;
  },
  rawQuery = "",
): ParsedView {
  const status: ViewStatus =
    payload.status === "pending" || payload.status === "approved" || payload.status === "rejected" ? payload.status : "all";
  const groupBy: ViewGroup =
    payload.group_by === "status" || payload.group_by === "drawing" || payload.group_by === "rule" || payload.group_by === "sheet"
      ? payload.group_by
      : "none";
  const source: ViewSource = payload.source === "llm" ? "llm" : "local";
  const lower = rawQuery.toLowerCase();
  const gdt = containsAny(lower, ["gd&t", "gdt", "true position", "perpendicularity", "flatness", "profile", "runout"]);
  return {
    status,
    ctq: Boolean(payload.ctq),
    gdt,
    nist: Boolean(payload.nist),
    calOverdue: Boolean(payload.cal_overdue),
    lowConfidence: Boolean(payload.low_confidence),
    sheet: payload.sheet ?? null,
    drawing: payload.drawing ?? null,
    rule: payload.rule ?? null,
    search: gdt && payload.search && containsAny(payload.search.toLowerCase(), ["gd&t", "gdt"]) ? null : (payload.search ?? null),
    sortFlagsDesc: Boolean(payload.sort_flags_desc),
    groupBy,
    source,
    note: payload.note ?? (source === "llm" ? "Interpreted by LLM." : "Interpreted locally."),
  };
}

export function viewSourceLabel(source: ViewSource): string {
  switch (source) {
    case "llm":
      return "LLM parser";
    case "local":
      return "Local parser";
    default: {
      const _exhaustive: never = source;
      return _exhaustive;
    }
  }
}
