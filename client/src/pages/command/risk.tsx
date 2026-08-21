import { Link } from "react-router-dom";
import { PandalStatusBadge, RiskBadge } from "@/components/command/status";
import { StatTile } from "@/components/command/kpi";
import { Card, CardHeader, EmptyState, PageHeader, ProgressBar } from "@/components/ui";
import { PageError, PageLoading } from "@/components/page-state";
import { useApi, useTitle } from "@/lib/hooks";
import type { PandalRow, RiskFactor } from "@/lib/types";

type RegisterRow = PandalRow & { riskFactors: RiskFactor[]; riskComputedAt: string | null };

/**
 * The risk register ranks live pandals and — critically — shows the top
 * contributing factors inline, so the list is actionable rather than a
 * league table of opaque numbers.
 */
export default function RiskPage() {
  useTitle("Risk Register");
  const { data, loading, error, reload } = useApi<RegisterRow[]>("/pandals/risk-register");

  if (loading) return <PageLoading label="Scoring live pandals…" />;
  if (error || !data) {
    return <PageError message={error ?? "Risk register unavailable"} onRetry={reload} />;
  }

  const pandals = data;
  const high = pandals.filter((p) => p.currentRiskLevel === "HIGH");
  const medium = pandals.filter((p) => p.currentRiskLevel === "MEDIUM");
  const low = pandals.filter((p) => p.currentRiskLevel === "LOW");

  // Which factors are driving risk across the whole district?
  const factorTotals = new Map<string, { label: string; count: number; points: number }>();
  for (const pandal of pandals) {
    for (const factor of pandal.riskFactors ?? []) {
      const entry = factorTotals.get(factor.code) ?? {
        label: factor.label,
        count: 0,
        points: 0,
      };
      entry.count += 1;
      entry.points += factor.points;
      factorTotals.set(factor.code, entry);
    }
  }
  const topDrivers = [...factorTotals.entries()]
    .sort((a, b) => b[1].points - a[1].points)
    .slice(0, 8);
  const maxDriverPoints = topDrivers[0]?.[1].points ?? 1;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Risk Register"
        subtitle="Rule-based scoring across every live pandal — the score assists judgement, it does not replace it"
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Live Pandals" value={pandals.length} />
        <StatTile label="High (61–100)" value={high.length} tone={high.length ? "crit" : "ok"} />
        <StatTile label="Medium (31–60)" value={medium.length} tone="warn" />
        <StatTile label="Low (0–30)" value={low.length} tone="ok" />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Ranked by Risk"
            subtitle="Top contributing factors shown for each pandal"
          />
          {pandals.length ? (
            <ul className="divide-y divide-cmd-border">
              {pandals.map((pandal) => {
                const factors = (pandal.riskFactors ?? []).slice(0, 4);
                return (
                  <li key={pandal.id} className="px-4 py-3">
                    <div className="flex flex-wrap items-start gap-3">
                      <RiskBadge
                        score={pandal.currentRiskScore}
                        level={pandal.currentRiskLevel}
                      />
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/pandals/${pandal.id}`}
                          className="block truncate text-sm font-medium text-cmd-text hover:text-brand"
                        >
                          {pandal.name}
                        </Link>
                        <div className="text-[11px] text-cmd-dim">
                          {pandal.location?.ward} · {pandal.policeStation?.name} ·{" "}
                          {pandal.expectedDailyFootfall.toLocaleString("en-IN")} visitors/day
                        </div>
                      </div>
                      <PandalStatusBadge status={pandal.status} />
                    </div>

                    <div className="mt-2 pl-1">
                      <ProgressBar
                        value={pandal.currentRiskScore}
                        tone={
                          pandal.currentRiskLevel === "HIGH"
                            ? "crit"
                            : pandal.currentRiskLevel === "MEDIUM"
                              ? "warn"
                              : "ok"
                        }
                      />
                      {factors.length ? (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {factors.map((factor) => (
                            <span
                              key={factor.code}
                              className="rounded border border-cmd-border bg-cmd-surface-2 px-1.5 py-0.5 text-[10px] text-cmd-muted"
                            >
                              <span className="font-semibold text-cmd-text">
                                +{factor.points}
                              </span>{" "}
                              {factor.label}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState title="No live pandals in your scope" />
          )}
        </Card>

        <Card>
          <CardHeader
            title="District Risk Drivers"
            subtitle="Total points contributed across all live pandals"
          />
          <div className="space-y-2.5 p-4">
            {topDrivers.map(([code, driver]) => (
              <div key={code}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-xs text-cmd-text">{driver.label}</span>
                  <span className="shrink-0 text-[11px] tabular text-cmd-dim">
                    {driver.count} pandal(s) · {driver.points} pts
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-cmd-surface-3">
                  <div
                    className="h-full rounded-full bg-brand"
                    style={{ width: `${(driver.points / maxDriverPoints) * 100}%` }}
                  />
                </div>
              </div>
            ))}
            {!topDrivers.length ? (
              <p className="text-xs text-cmd-dim">No risk factors are currently recorded.</p>
            ) : null}
          </div>
        </Card>
      </div>
    </div>
  );
}
