import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";

function buttonClass(variant: ButtonVariant): string {
  switch (variant) {
    case "primary":
      return "bg-accent text-white hover:bg-accent-hover disabled:bg-line disabled:text-muted";
    case "secondary":
      return "border border-line bg-surface text-ink hover:bg-raised disabled:text-muted";
    case "danger":
      return "border border-bad/30 bg-surface text-bad hover:bg-bad-soft disabled:text-muted";
    case "ghost":
      return "text-secondary hover:bg-raised hover:text-ink disabled:text-muted";
    default: {
      const _exhaustive: never = variant;
      return _exhaustive;
    }
  }
}

export function Button({
  variant = "primary",
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      className={`inline-flex h-10 items-center justify-center rounded-control px-4 text-sm font-medium transition-colors duration-150 disabled:cursor-not-allowed ${buttonClass(variant)} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function MicroLabel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`micro ${className}`}>{children}</p>;
}

export function PageHeader({
  title,
  description,
  search,
  secondary,
  primary,
}: {
  title: string;
  description?: string;
  search?: ReactNode;
  secondary?: ReactNode;
  primary?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-serif text-[32px] font-medium leading-[1.15] tracking-tight text-ink">{title}</h1>
        {description ? <p className="mt-2 max-w-2xl text-sm leading-5 text-secondary">{description}</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {search}
        {secondary}
        {primary}
      </div>
    </div>
  );
}

export function KpiStrip({
  items,
}: {
  items: { label: string; value: string; note: string }[];
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => (
        <section key={item.label} className="rounded-card border border-line bg-surface px-4 py-4 shadow-raise">
          <MicroLabel>{item.label}</MicroLabel>
          <p className="mt-3 font-mono text-[28px] font-medium tabular leading-none text-ink">{item.value}</p>
          <p className="mt-2 text-sm text-muted">{item.note}</p>
        </section>
      ))}
    </div>
  );
}

export function Alert({
  tone,
  children,
}: {
  tone: "error" | "warn" | "good" | "info";
  children: ReactNode;
}) {
  const styles = (() => {
    switch (tone) {
      case "error":
        return "border-bad/20 bg-bad-soft text-bad";
      case "warn":
        return "border-warn/20 bg-warn-soft text-warn";
      case "good":
        return "border-good/20 bg-good-soft text-good";
      case "info":
        return "border-line bg-raised text-secondary";
      default: {
        const _exhaustive: never = tone;
        return _exhaustive;
      }
    }
  })();
  return <div className={`rounded-control border px-4 py-3 text-sm leading-5 ${styles}`}>{children}</div>;
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-card border border-line bg-surface px-6 py-12 text-center">
      <p className="font-serif text-xl font-medium text-ink">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-sm leading-5 text-secondary">{body}</p>
      {action ? <div className="mt-6 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-control bg-raised ${className}`} />;
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block text-sm text-secondary">
      <span className="mb-1.5 block font-medium text-ink">{label}</span>
      {children}
    </label>
  );
}

const controlClass =
  "h-10 rounded-control border border-line bg-surface px-3 text-sm text-ink placeholder:text-muted";

export function TextInput({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${controlClass} w-full ${className}`} {...props} />;
}

export function TextArea({ className = "", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted ${className}`}
      {...props}
    />
  );
}

export function Select({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  const width = className.includes("w-") ? "" : "w-full";
  return <select className={`${controlClass} ${width} bg-surface ${className}`} {...props} />;
}

export function Balloon({ n }: { n: number }) {
  return (
    <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full border border-ink/20 px-1 font-mono text-xs tabular text-ink">
      {n}
    </span>
  );
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-card border border-line bg-surface shadow-raise ${className}`}>{children}</section>;
}

export function Provenance({ children }: { children: string }) {
  return <p className="micro mt-2 text-accent-ink">{children}</p>;
}

export function Callout({
  tone,
  children,
}: {
  tone: "good" | "warn";
  children: ReactNode;
}) {
  const styles = tone === "good" ? "border-good/20 bg-good-soft text-good" : "border-warn/20 bg-warn-soft text-warn";
  return <div className={`rounded-control border px-4 py-3 text-sm leading-5 ${styles}`}>{children}</div>;
}

export function MetaGrid({
  items,
}: {
  items: { label: string; value: string; accent?: boolean }[];
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {items.map((item) => (
        <div
          key={item.label}
          className={`rounded-control border px-3 py-3 ${
            item.accent ? "border-accent/30 bg-accent-soft" : "border-line bg-raised"
          }`}
        >
          <MicroLabel>{item.label}</MicroLabel>
          <p className="mt-1 font-mono text-sm tabular text-ink">{item.value}</p>
        </div>
      ))}
    </div>
  );
}

export function ConfidenceField({
  confidence,
  accepted,
  onAccept,
  onEdit,
}: {
  confidence: number;
  accepted?: boolean;
  onAccept: () => void;
  onEdit: () => void;
}) {
  const pct = Math.round(confidence * 100);
  const needsReview = !accepted && confidence < 0.75;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className={`font-mono text-xs tabular ${needsReview ? "font-medium text-warn" : "text-muted"}`}>
        {pct}% confidence{needsReview ? " · review" : accepted ? " · accepted" : ""}
      </span>
      <button type="button" className="text-xs font-medium text-accent hover:underline" onClick={onAccept}>
        Accept
      </button>
      <button type="button" className="text-xs font-medium text-secondary hover:underline" onClick={onEdit}>
        Edit
      </button>
    </div>
  );
}

export function SectionHead({
  title,
  hint,
}: {
  title: string;
  hint?: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
      <h2 className="text-base font-medium text-ink">{title}</h2>
      {hint ? <p className="micro">{hint}</p> : null}
    </div>
  );
}
