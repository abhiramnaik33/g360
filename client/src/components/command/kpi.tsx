import * as React from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

/**
 * Command-centre KPI tiles. A tile is a group header plus a row of metrics;
 * the primary metric is large, the supporting metrics stay dense and scannable.
 */

export type Metric = {
  label: string;
  value: number | string;
  tone?: "default" | "ok" | "warn" | "crit" | "info";
  href?: string;
};

const TONE_TEXT: Record<NonNullable<Metric["tone"]>, string> = {
  default: "text-cmd-text",
  ok: "text-status-ok",
  warn: "text-status-warn",
  crit: "text-status-crit",
  info: "text-status-info",
};

export function KpiGroup({
  title,
  icon,
  primary,
  metrics,
  href,
  className,
}: {
  title: string;
  icon?: React.ReactNode;
  primary: Metric;
  metrics: Metric[];
  href?: string;
  className?: string;
}) {
  const heading = (
    <div className="flex items-center gap-2">
      {icon ? <span className="text-cmd-dim">{icon}</span> : null}
      <span className="label-caps">{title}</span>
    </div>
  );

  return (
    <div
      className={cn(
        "rounded-card border border-cmd-border bg-cmd-surface p-3",
        className,
      )}
    >
      <div className="flex items-center justify-between">
        {href ? (
          <Link to={href} className="hover:text-brand">
            {heading}
          </Link>
        ) : (
          heading
        )}
      </div>

      <div className="mt-2 flex items-baseline gap-2">
        <span
          className={cn(
            "text-3xl font-semibold tabular leading-none",
            TONE_TEXT[primary.tone ?? "default"],
          )}
        >
          {primary.value}
        </span>
        <span className="text-xs text-cmd-dim">{primary.label}</span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-cmd-border pt-2">
        {metrics.map((m) => {
          const body = (
            <>
              <span className="truncate text-[11px] text-cmd-dim">
                {m.label}
              </span>
              <span
                className={cn(
                  "ml-auto text-xs font-semibold tabular",
                  TONE_TEXT[m.tone ?? "default"],
                )}
              >
                {m.value}
              </span>
            </>
          );
          return m.href ? (
            <Link
              key={m.label}
              to={m.href}
              className="flex items-center gap-1 rounded px-1 -mx-1 hover:bg-cmd-surface-2"
            >
              {body}
            </Link>
          ) : (
            <div key={m.label} className="flex items-center gap-1">
              {body}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Single-number tile for compact rows. */
export function StatTile({
  label,
  value,
  hint,
  tone = "default",
  href,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: NonNullable<Metric["tone"]>;
  href?: string;
}) {
  const inner = (
    <div className="rounded-card border border-cmd-border bg-cmd-surface px-3 py-2.5">
      <div className="label-caps truncate">{label}</div>
      <div
        className={cn(
          "mt-1 text-2xl font-semibold tabular leading-none",
          TONE_TEXT[tone],
        )}
      >
        {value}
      </div>
      {hint ? (
        <div className="mt-1 truncate text-[11px] text-cmd-dim">{hint}</div>
      ) : null}
    </div>
  );
  return href ? (
    <Link to={href} className="block hover:brightness-110">
      {inner}
    </Link>
  ) : (
    inner
  );
}
