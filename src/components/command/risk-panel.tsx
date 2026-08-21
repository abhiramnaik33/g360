import * as React from "react";
import { Card, CardBody, CardHeader, ProgressBar } from "@/components/ui";
import { riskHex } from "@/components/command/status";
import { cn } from "@/lib/utils";

type Factor = {
  group: string;
  code: string;
  label: string;
  points: number;
  detail?: string;
};

const GROUP_LABELS: Record<string, string> = {
  CROWD: "Crowd",
  LOCATION: "Location",
  SAFETY: "Safety",
  HISTORY: "History",
  RESOURCES: "Resources",
  LIVE: "Live signals",
};

/**
 * Shows *why* a pandal carries the score it does. The concept is explicit that
 * the score assists an officer's judgement rather than replacing it, so the
 * contributing factors are always visible alongside the number.
 */
export function RiskPanel({
  score,
  level,
  factors,
  history,
  className,
}: {
  score: number;
  level: string;
  factors: Factor[];
  history?: Array<{ score: number; at: string }>;
  className?: string;
}) {
  const colour = riskHex(level);
  const max = factors.length ? Math.max(...factors.map((f) => f.points)) : 1;
  const previous = history && history.length > 1 ? history[history.length - 2].score : null;
  const delta = previous != null ? score - previous : null;

  return (
    <Card className={className}>
      <CardHeader
        title="Risk Assessment"
        subtitle="Rule-based engine · every factor shown"
      />
      <CardBody className="space-y-3">
        <div className="flex items-baseline gap-3">
          <span
            className="text-4xl font-bold tabular leading-none"
            style={{ color: colour }}
          >
            {score}
          </span>
          <div>
            <div className="text-sm font-semibold" style={{ color: colour }}>
              {level}
            </div>
            {delta != null && delta !== 0 ? (
              <div
                className={cn(
                  "text-[11px] font-medium",
                  delta > 0 ? "text-status-crit" : "text-status-ok",
                )}
              >
                {delta > 0 ? "▲" : "▼"} {Math.abs(delta)} since last assessment
              </div>
            ) : (
              <div className="text-[11px] text-cmd-dim">No change</div>
            )}
          </div>
        </div>

        <ProgressBar
          value={score}
          tone={level === "HIGH" ? "crit" : level === "MEDIUM" ? "warn" : "ok"}
        />

        <div className="flex justify-between text-[10px] text-cmd-dim">
          <span>0 · LOW</span>
          <span>31 · MEDIUM</span>
          <span>61 · HIGH</span>
          <span>100</span>
        </div>

        {factors.length ? (
          <ul className="space-y-1.5 border-t border-cmd-border pt-3">
            {factors.map((factor) => (
              <li key={factor.code} className="flex items-start gap-2.5">
                <span
                  className="mt-0.5 w-8 shrink-0 text-right text-xs font-semibold tabular"
                  style={{ color: colour }}
                >
                  +{factor.points}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs text-cmd-text">
                    {factor.label}
                  </span>
                  {factor.detail ? (
                    <span className="block text-[11px] text-cmd-dim">
                      {factor.detail}
                    </span>
                  ) : null}
                  <span className="mt-0.5 inline-block rounded bg-cmd-surface-3 px-1 text-[9px] uppercase tracking-wider text-cmd-dim">
                    {GROUP_LABELS[factor.group] ?? factor.group}
                  </span>
                </span>
                <span className="mt-1 h-1 w-10 shrink-0 overflow-hidden rounded-full bg-cmd-surface-3">
                  <span
                    className="block h-full rounded-full"
                    style={{
                      width: `${(factor.points / max) * 100}%`,
                      backgroundColor: colour,
                    }}
                  />
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="border-t border-cmd-border pt-3 text-xs text-cmd-dim">
            No risk factors are currently contributing to this score.
          </p>
        )}
      </CardBody>
    </Card>
  );
}
