import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";

function buttonClass(variant: ButtonVariant): string {
  switch (variant) {
    case "primary":
      return "bg-accent text-white hover:bg-accent-hover disabled:bg-accent/50";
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

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[28px] font-medium leading-[1.15] tracking-tight text-ink">{title}</h1>
        {description ? <p className="mt-2 max-w-2xl text-sm leading-5 text-secondary">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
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
      <p className="text-base font-medium text-ink">{title}</p>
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
  return <section className={`rounded-card border border-line bg-surface ${className}`}>{children}</section>;
}
