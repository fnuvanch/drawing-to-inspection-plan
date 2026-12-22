import { gageStatusLabel, reviewStatusLabel, ruleResultLabel } from "../types";

export type Tone = "neutral" | "good" | "warn" | "action" | "bad" | "ctq";

function pillClass(tone: Tone): string {
  switch (tone) {
    case "neutral":
      return "border-slate-200 bg-slate-100 text-slate-700";
    case "good":
      return "border-emerald-200 bg-emerald-50 text-emerald-800";
    case "warn":
      return "border-amber-200 bg-amber-50 text-amber-800";
    case "action":
      return "border-indigo-200 bg-indigo-50 text-indigo-800";
    case "bad":
      return "border-rose-200 bg-rose-50 text-rose-800";
    case "ctq":
      return "border-[var(--brand-border,#FDE68A)] bg-[var(--brand-soft,#FEF3C7)] text-[var(--brand-text,#92400E)]";
    default: {
      const _exhaustive: never = tone;
      return _exhaustive;
    }
  }
}

export function Badge({
  children,
  tone = "neutral",
  animatePop = false,
  className = "",
}: {
  children: string;
  tone?: Tone;
  animatePop?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-4 whitespace-nowrap ${pillClass(tone)} ${
        animatePop ? "t-score-pop" : ""
      } ${className}`}
    >
      {children}
    </span>
  );
}

export function ReviewBadge({ status, animatePop = false }: { status: string; animatePop?: boolean }) {
  try {
    const label = reviewStatusLabel(status);
    let tone: Tone = "neutral";
    switch (status) {
      case "auto_approved":
      case "approved":
        tone = "good";
        break;
      case "pending_review":
        tone = "action";
        break;
      case "rejected":
        tone = "bad";
        break;
      default:
        tone = "neutral";
    }
    return (
      <Badge tone={tone} animatePop={animatePop}>
        {label}
      </Badge>
    );
  } catch {
    return <Badge>{status}</Badge>;
  }
}

export function RuleBadge({ result }: { result: string }) {
  try {
    const label = ruleResultLabel(result);
    let tone: Tone = "neutral";
    switch (result) {
      case "pass":
        tone = "good";
        break;
      case "warn":
        tone = "warn";
        break;
      case "fail":
        tone = "bad";
        break;
      default:
        tone = "neutral";
    }
    return <Badge tone={tone}>{label}</Badge>;
  } catch {
    return <Badge>{result}</Badge>;
  }
}

export function GageBadge({ status }: { status: string }) {
  try {
    const label = gageStatusLabel(status);
    let tone: Tone = "neutral";
    switch (status) {
      case "available":
        tone = "good";
        break;
      case "cal_overdue":
        tone = "bad";
        break;
      case "in_use":
        tone = "action";
        break;
      default:
        tone = "neutral";
    }
    return <Badge tone={tone}>{label}</Badge>;
  } catch {
    return <Badge>{status}</Badge>;
  }
}

export function DrawingStatusBadge({ status, label }: { status: string; label: string }) {
  let tone: Tone = "neutral";
  switch (status) {
    case "approved":
      tone = "good";
      break;
    case "in_review":
      tone = "action";
      break;
    case "extracted":
    case "processed":
      tone = "warn";
      break;
    case "uploaded":
      tone = "neutral";
      break;
    case "rejected":
      tone = "bad";
      break;
    default:
      tone = "neutral";
  }
  return <Badge tone={tone}>{label}</Badge>;
}
