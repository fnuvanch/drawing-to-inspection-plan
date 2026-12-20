import { gageStatusLabel, reviewStatusLabel, ruleResultLabel } from "../types";

type Tone = "neutral" | "good" | "warn" | "bad" | "ctq";

const TONES: Record<Tone, string> = {
  neutral: "bg-slate-200 text-ink",
  good: "bg-emerald-100 text-emerald-900",
  warn: "bg-amber-100 text-amber-900",
  bad: "bg-rose-100 text-rose-900",
  ctq: "bg-orange-100 text-copper",
};

export function Badge({ children, tone = "neutral" }: { children: string; tone?: Tone }) {
  return (
    <span className={`inline-flex rounded px-2 py-0.5 text-xs font-semibold ${TONES[tone]}`}>
      {children}
    </span>
  );
}

export function ReviewBadge({ status }: { status: string }) {
  let tone: Tone = "neutral";
  try {
    const label = reviewStatusLabel(status);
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
