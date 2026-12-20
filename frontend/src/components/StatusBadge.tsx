import { gageStatusLabel, reviewStatusLabel, ruleResultLabel } from "../types";

type Tone = "neutral" | "good" | "warn" | "bad" | "ctq";

const DOT: Record<Tone, string> = {
  neutral: "bg-muted",
  good: "bg-good",
  warn: "bg-warn",
  bad: "bg-bad",
  ctq: "bg-stamp",
};

const TEXT: Record<Tone, string> = {
  neutral: "text-secondary",
  good: "text-good",
  warn: "text-warn",
  bad: "text-bad",
  ctq: "text-stamp",
};

export function Badge({ children, tone = "neutral" }: { children: string; tone?: Tone }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${TEXT[tone]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${DOT[tone]}`} aria-hidden="true" />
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
    const tone: Tone = result === "pass" ? "good" : result === "warn" ? "warn" : "bad";
    return <Badge tone={tone}>{label}</Badge>;
  } catch {
    return <Badge>{result}</Badge>;
  }
}

export function GageBadge({ status }: { status: string }) {
  try {
    const label = gageStatusLabel(status);
    const tone: Tone = status === "available" ? "good" : status === "cal_overdue" ? "bad" : "warn";
    return <Badge tone={tone}>{label}</Badge>;
  } catch {
    return <Badge>{status}</Badge>;
  }
}
