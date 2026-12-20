import { gageStatusLabel, reviewStatusLabel, ruleResultLabel } from "../types";

type Tone = "neutral" | "good" | "warn" | "action" | "bad" | "ctq";

function pillClass(tone: Tone): string {
  switch (tone) {
    case "neutral":
      return "bg-raised text-secondary";
    case "good":
      return "bg-good-soft text-good";
    case "warn":
      return "bg-warn-soft text-warn";
    case "action":
      return "bg-action-soft text-action";
    case "bad":
      return "bg-bad-soft text-bad";
    case "ctq":
      return "bg-accent-soft text-accent-ink";
    default: {
      const _exhaustive: never = tone;
      return _exhaustive;
    }
  }
}

export function Badge({ children, tone = "neutral" }: { children: string; tone?: Tone }) {
  return (
    <span className={`inline-flex items-center rounded-pill px-2.5 py-0.5 text-xs font-medium ${pillClass(tone)}`}>
      {children}
    </span>
  );
}

export function ReviewBadge({ status }: { status: string }) {
  try {
    const label = reviewStatusLabel(status);
    let tone: Tone = "neutral";
    switch (status) {
      case "auto_approved":
      case "approved":
        tone = "good";
        break;
      case "pending_review":
        tone = "warn";
        break;
      case "rejected":
        tone = "bad";
        break;
      default:
        tone = "neutral";
    }
    return <Badge tone={tone}>{label}</Badge>;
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
    case "extracted":
    case "processed":
      tone = "warn";
      break;
    case "uploaded":
      tone = "action";
      break;
    case "rejected":
      tone = "bad";
      break;
    default:
      tone = "neutral";
  }
  return <Badge tone={tone}>{label}</Badge>;
}
