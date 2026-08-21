import * as React from "react";
import { cn } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/* Card                                                                        */
/* -------------------------------------------------------------------------- */

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-card border border-cmd-border bg-cmd-surface",
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  title,
  subtitle,
  action,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-3 border-b border-cmd-border px-4 py-3",
        className,
      )}
      {...props}
    >
      <div className="min-w-0">
        {title ? (
          <h2 className="truncate text-sm font-semibold text-cmd-text">
            {title}
          </h2>
        ) : null}
        {subtitle ? (
          <p className="mt-0.5 truncate text-xs text-cmd-dim">{subtitle}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function CardBody({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-4", className)} {...props} />;
}

/* -------------------------------------------------------------------------- */
/* Button                                                                      */
/* -------------------------------------------------------------------------- */

type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "danger"
  | "success"
  | "outline";
type ButtonSize = "sm" | "md" | "lg";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-brand text-cmd-bg hover:bg-brand-strong font-semibold disabled:bg-brand/40",
  secondary:
    "bg-cmd-surface-3 text-cmd-text hover:bg-cmd-border-strong border border-cmd-border-strong",
  outline:
    "border border-cmd-border-strong text-cmd-text hover:bg-cmd-surface-2",
  ghost: "text-cmd-muted hover:bg-cmd-surface-2 hover:text-cmd-text",
  danger: "bg-status-crit text-white hover:bg-status-crit/85 font-semibold",
  success: "bg-status-ok text-cmd-bg hover:bg-status-ok/85 font-semibold",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs gap-1.5",
  md: "h-9 px-4 text-sm gap-2",
  lg: "h-11 px-5 text-sm gap-2",
};

export function Button({
  className,
  variant = "secondary",
  size = "md",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center rounded-card transition-colors disabled:cursor-not-allowed disabled:opacity-60",
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      )}
      {...props}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Badge                                                                       */
/* -------------------------------------------------------------------------- */

export type BadgeTone =
  | "ok"
  | "warn"
  | "crit"
  | "info"
  | "idle"
  | "brand"
  | "neutral";

const BADGE_TONES: Record<BadgeTone, string> = {
  ok: "bg-status-ok-soft text-status-ok border-status-ok/40",
  warn: "bg-status-warn-soft text-status-warn border-status-warn/40",
  crit: "bg-status-crit-soft text-status-crit border-status-crit/40",
  info: "bg-status-info-soft text-status-info border-status-info/40",
  idle: "bg-status-idle-soft text-cmd-muted border-cmd-border-strong",
  brand: "bg-brand-soft/40 text-brand border-brand/40",
  neutral: "bg-cmd-surface-3 text-cmd-muted border-cmd-border-strong",
};

export function Badge({
  tone = "neutral",
  className,
  dot = false,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  tone?: BadgeTone;
  dot?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded border px-1.5 py-0.5 text-[11px] font-medium leading-4",
        BADGE_TONES[tone],
        className,
      )}
      {...props}
    >
      {dot ? (
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
      ) : null}
      {props.children}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Form controls                                                               */
/* -------------------------------------------------------------------------- */

const FIELD_BASE =
  "w-full rounded-card border border-cmd-border-strong bg-cmd-surface-2 px-3 text-sm text-cmd-text placeholder:text-cmd-dim focus:border-brand focus:outline-none disabled:opacity-60";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(function Input({ className, ...props }, ref) {
  return (
    <input ref={ref} className={cn(FIELD_BASE, "h-9", className)} {...props} />
  );
});

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={cn(FIELD_BASE, "min-h-20 py-2", className)}
      {...props}
    />
  );
});

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(function Select({ className, ...props }, ref) {
  return (
    <select
      ref={ref}
      className={cn(FIELD_BASE, "h-9 appearance-none pr-8", className)}
      {...props}
    />
  );
});

export function Field({
  label,
  hint,
  error,
  required,
  className,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 flex items-baseline gap-1 text-xs font-medium text-cmd-muted">
        {label}
        {required ? <span className="text-status-crit">*</span> : null}
      </span>
      {children}
      {error ? (
        <span className="mt-1 block text-xs text-status-crit">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-xs text-cmd-dim">{hint}</span>
      ) : null}
    </label>
  );
}

export function Checkbox({
  label,
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-2 text-sm text-cmd-text",
        className,
      )}
    >
      <input
        type="checkbox"
        className="h-4 w-4 shrink-0 accent-brand"
        {...props}
      />
      {label}
    </label>
  );
}

/* -------------------------------------------------------------------------- */
/* Table                                                                       */
/* -------------------------------------------------------------------------- */

export function Table({
  className,
  ...props
}: React.TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className="w-full overflow-x-auto">
      <table
        className={cn("w-full border-collapse text-sm", className)}
        {...props}
      />
    </div>
  );
}

export function Th({
  className,
  ...props
}: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className={cn(
        "label-caps border-b border-cmd-border bg-cmd-surface-2 px-3 py-2 text-left font-semibold",
        className,
      )}
      {...props}
    />
  );
}

export function Td({
  className,
  ...props
}: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td
      className={cn(
        "border-b border-cmd-border px-3 py-2 align-middle text-cmd-text",
        className,
      )}
      {...props}
    />
  );
}

export function Tr({
  className,
  ...props
}: React.HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr className={cn("hover:bg-cmd-surface-2/60", className)} {...props} />
  );
}

/* -------------------------------------------------------------------------- */
/* Layout helpers                                                              */
/* -------------------------------------------------------------------------- */

export function PageHeader({
  title,
  subtitle,
  actions,
  breadcrumb,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  breadcrumb?: React.ReactNode;
}) {
  return (
    <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {breadcrumb ? <div className="mb-1">{breadcrumb}</div> : null}
        <h1 className="text-xl font-semibold tracking-tight text-cmd-text">
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-1 text-sm text-cmd-muted">{subtitle}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </header>
  );
}

export function EmptyState({
  title,
  message,
  action,
}: {
  title: string;
  message?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center">
      <p className="text-sm font-medium text-cmd-muted">{title}</p>
      {message ? <p className="text-xs text-cmd-dim">{message}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function DataList({
  items,
  className,
  columns = 2,
}: {
  items: Array<{ label: string; value: React.ReactNode }>;
  className?: string;
  columns?: 1 | 2 | 3;
}) {
  const colClass =
    columns === 1
      ? "sm:grid-cols-1"
      : columns === 3
        ? "sm:grid-cols-3"
        : "sm:grid-cols-2";
  return (
    <dl className={cn("grid grid-cols-1 gap-x-6 gap-y-3", colClass, className)}>
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="label-caps">{item.label}</dt>
          <dd className="mt-0.5 text-sm text-cmd-text">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn("h-px w-full bg-cmd-border", className)} />;
}

export function ProgressBar({
  value,
  tone = "brand",
  className,
}: {
  value: number;
  tone?: "brand" | "ok" | "warn" | "crit";
  className?: string;
}) {
  const toneClass = {
    brand: "bg-brand",
    ok: "bg-status-ok",
    warn: "bg-status-warn",
    crit: "bg-status-crit",
  }[tone];
  return (
    <div
      className={cn(
        "h-1.5 w-full overflow-hidden rounded-full bg-cmd-surface-3",
        className,
      )}
    >
      <div
        className={cn("h-full rounded-full", toneClass)}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}
