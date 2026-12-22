import { useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Check, Copy } from "lucide-react";

type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";
type ButtonSize = "md" | "sm";

function buttonClass(variant: ButtonVariant): string {
  switch (variant) {
    case "primary":
      return "bg-[var(--brand,#D97706)] text-white hover:bg-[var(--brand-hover,#B45309)] disabled:bg-slate-200 disabled:text-slate-500";
    case "secondary":
      return "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300 disabled:text-slate-400";
    case "danger":
      return "border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 disabled:text-slate-400";
    case "ghost":
      return "text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:text-slate-400";
    default: {
      const _exhaustive: never = variant;
      return _exhaustive;
    }
  }
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize }) {
  const sizeClass = size === "sm" ? "h-8 px-3 text-xs" : "h-9 px-3.5 text-sm";
  return (
    <button
      className={`t-press t-focus inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg font-medium disabled:cursor-not-allowed ${sizeClass} ${buttonClass(variant)} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function CopyButton({
  value,
  label = "Copy",
  copiedLabel = "Copied",
  className = "",
}: {
  value: string;
  label?: string;
  copiedLabel?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* ignore clipboard denial */
    }
  }

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label={copied ? copiedLabel : label}
      className={`t-press t-focus inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border px-2 text-[11px] font-medium ${
        copied
          ? "t-score-pop border-emerald-200 bg-emerald-50 text-emerald-800"
          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
      } ${className}`}
    >
      {copied ? <Check size={12} strokeWidth={2.2} aria-hidden="true" /> : <Copy size={12} strokeWidth={1.75} aria-hidden="true" />}
      <span>{copied ? copiedLabel : label}</span>
    </button>
  );
}

export function MicroLabel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`micro-label ${className}`}>{children}</p>;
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
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/80 pb-4">
      <div className="min-w-0">
        <h1 className="font-display-serif text-2xl font-normal tracking-tight text-slate-900 sm:text-[28px] sm:leading-[1.18]">
          {title}
        </h1>
        {description ? <p className="mt-1.5 text-sm text-slate-600">{description}</p> : null}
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
  items: { label: string; value: string; note: string; popKey?: string | number }[];
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => (
        <section key={item.label} className="rounded-xl border border-slate-200 bg-white p-4">
          <MicroLabel>{item.label}</MicroLabel>
          <p
            key={item.popKey ?? item.value}
            className={`mt-2 font-mono-num text-2xl font-bold leading-none text-slate-900 ${item.popKey !== undefined ? "t-score-pop" : ""}`}
          >
            {item.value}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">{item.note}</p>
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
        return "border-rose-200 bg-rose-50 text-rose-900";
      case "warn":
        return "border-amber-200 bg-amber-50 text-amber-950";
      case "good":
        return "border-emerald-200 bg-emerald-50 text-emerald-950";
      case "info":
        return "border-slate-200 bg-slate-50 text-slate-700";
      default: {
        const _exhaustive: never = tone;
        return _exhaustive;
      }
    }
  })();
  return <div className={`t-drawer-in rounded-xl border px-4 py-3 text-xs leading-relaxed sm:text-sm ${styles}`}>{children}</div>;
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
    <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
      <p className="font-display-serif text-xl font-normal text-slate-900">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">{body}</p>
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-slate-200/70 ${className}`} />;
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block text-xs text-slate-600">
      <span className="mb-1.5 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  );
}

const controlClass =
  "t-focus h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400";

export function TextInput({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${controlClass} w-full min-w-0 ${className}`} {...props} />;
}

export function TextArea({ className = "", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`t-focus w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 ${className}`}
      {...props}
    />
  );
}

export function Select({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  const width = className.includes("w-") ? "" : "w-full";
  return <select className={`${controlClass} ${width} min-w-0 cursor-pointer bg-white ${className}`} {...props} />;
}

export function Balloon({ n, active = false }: { n: number; active?: boolean }) {
  return (
    <span
      className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full border px-1 font-mono-num text-[11px] font-semibold ${
        active
          ? "border-[var(--brand,#D97706)] bg-[var(--brand,#D97706)] text-white"
          : "border-slate-300 bg-slate-50 text-slate-800"
      }`}
    >
      {n}
    </span>
  );
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-slate-200 bg-white ${className}`}>{children}</section>;
}

export function Provenance({ children, className = "" }: { children: string; className?: string }) {
  return (
    <p className={`micro-label inline-flex items-center gap-1.5 text-slate-500 ${className}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand,#D97706)]" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

export function Callout({
  tone,
  title,
  children,
}: {
  tone: "good" | "warn" | "info";
  title?: string;
  children: ReactNode;
}) {
  const styles =
    tone === "good"
      ? {
          box: "border-emerald-200 bg-emerald-50/90 text-emerald-950",
          heading: "text-emerald-800",
          body: "text-emerald-900",
        }
      : tone === "warn"
        ? {
            box: "border-amber-200 bg-amber-50/90 text-amber-950",
            heading: "text-amber-800",
            body: "text-amber-900",
          }
        : {
            box: "border-indigo-200 bg-indigo-50/90 text-indigo-950",
            heading: "text-indigo-800",
            body: "text-indigo-900",
          };

  return (
    <div className={`rounded-xl border p-3.5 ${styles.box}`}>
      {title ? <p className={`text-[11px] font-semibold uppercase tracking-wider ${styles.heading}`}>{title}</p> : null}
      <div className={`${title ? "mt-1" : ""} text-xs leading-relaxed ${styles.body}`}>{children}</div>
    </div>
  );
}

export function MetaGrid({
  items,
}: {
  items: { label: string; value: string; accent?: boolean }[];
}) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-slate-100 pt-3">
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="micro-label">{item.label}</dt>
          <dd
            className={`mt-0.5 truncate font-mono-num text-xs font-semibold ${
              item.accent ? "text-[var(--brand-text,#92400E)]" : "text-slate-900"
            }`}
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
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
  const isAccepted = Boolean(accepted || confidence >= 0.99);
  const needsReview = !isAccepted && confidence < 0.75;

  const pillTone = isAccepted
    ? "t-score-pop border-emerald-200 bg-emerald-50 text-emerald-800"
    : needsReview
      ? "border-amber-200 bg-amber-50 text-amber-800"
      : "border-slate-200 bg-slate-100 text-slate-700";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span
        key={`${pct}-${isAccepted ? "ok" : "rev"}`}
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono-num text-[11px] font-semibold ${pillTone}`}
      >
        {isAccepted ? <Check size={11} strokeWidth={2.5} aria-hidden="true" /> : null}
        {pct}% confidence{needsReview ? " · review" : isAccepted ? " · verified" : ""}
      </span>
      {!isAccepted ? (
        <button
          type="button"
          className="t-press t-focus cursor-pointer rounded-md border border-emerald-200 bg-emerald-50/70 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
          onClick={(event) => {
            event.stopPropagation();
            onAccept();
          }}
        >
          Accept
        </button>
      ) : null}
      <button
        type="button"
        className="t-press t-focus cursor-pointer rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
        onClick={(event) => {
          event.stopPropagation();
          onEdit();
        }}
      >
        Edit
      </button>
    </div>
  );
}

export function SectionHead({
  title,
  hint,
  right,
}: {
  title: string;
  hint?: string;
  right?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      </div>
      <div className="flex items-center gap-3">
        {hint ? <p className="micro-label">{hint}</p> : null}
        {right}
      </div>
    </div>
  );
}
