import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { PandalStatusBadge, RiskBadge } from "@/components/command/status";
import { StatTile } from "@/components/command/kpi";
import {
  Badge,
  Card,
  EmptyState,
  Input,
  PageHeader,
  Table,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import { PageError, PageLoading } from "@/components/page-state";
import { useApi, useTitle } from "@/lib/hooks";
import { query as toQuery } from "@/lib/api";
import { PANDAL_STATUS, PANDAL_STATUS_LABELS, RISK_LEVELS } from "@/lib/constants";
import { relativeTime } from "@/lib/utils";
import type { PandalRow, ReferenceData } from "@/lib/types";

export default function PandalsPage() {
  useTitle("Pandals");
  const [params, setParams] = useSearchParams();

  const status = params.get("status") ?? "ALL";
  const risk = params.get("risk") ?? "ALL";
  const ward = params.get("ward") ?? "ALL";
  const stationId = params.get("station") ?? "ALL";
  const search = params.get("q") ?? "";
  const mismatch = params.get("mismatch") === "1";

  const [searchDraft, setSearchDraft] = useState(search);

  const pandalsQuery = useApi<PandalRow[]>(
    `/pandals${toQuery({
      status,
      risk,
      ward,
      stationId,
      mismatch: mismatch ? "1" : undefined,
      search: search || undefined,
    })}`,
  );
  const reference = useApi<ReferenceData>("/command/reference");

  /** Builds the URL for a filter change, dropping anything set to "ALL". */
  const href = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    const merged: Record<string, string | undefined> = {
      status,
      risk,
      ward,
      station: stationId,
      q: search,
      ...patch,
    };
    for (const [key, value] of Object.entries(merged)) {
      if (value && value !== "ALL") next.set(key, value);
    }
    if (patch.mismatch === "1" || (mismatch && patch.mismatch === undefined)) {
      next.set("mismatch", "1");
    }
    return `/pandals${next.toString() ? `?${next}` : ""}`;
  };

  function submitSearch(event: React.FormEvent) {
    event.preventDefault();
    const next = new URLSearchParams(params);
    if (searchDraft.trim()) next.set("q", searchDraft.trim());
    else next.delete("q");
    setParams(next);
  }

  const pandals = pandalsQuery.data ?? [];
  const stations = reference.data?.stations ?? [];
  const wards = reference.data?.wards ?? [];

  const counts = {
    total: pandals.length,
    live: pandals.filter((p) => ["ACTIVE", "APPROVED"].includes(p.status)).length,
    highRisk: pandals.filter((p) => p.currentRiskLevel === "HIGH").length,
    withComplaints: pandals.filter((p) => p.openComplaints > 0).length,
    mismatch: pandals.filter((p) => p.locationMismatch).length,
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Pandal Register"
        subtitle="Every registered pandal, its permission state and live risk"
        actions={
          <Link
            to="/map"
            className="rounded-card border border-cmd-border-strong px-3 py-1.5 text-xs font-medium text-cmd-text hover:bg-cmd-surface-2"
          >
            View on map
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatTile label="Matching" value={counts.total} />
        <StatTile label="Live" value={counts.live} tone="ok" />
        <StatTile label="High Risk" value={counts.highRisk} tone={counts.highRisk ? "crit" : "ok"} />
        <StatTile
          label="With Complaints"
          value={counts.withComplaints}
          tone={counts.withComplaints ? "warn" : "ok"}
        />
        <StatTile
          label="Location Mismatch"
          value={counts.mismatch}
          tone={counts.mismatch ? "crit" : "ok"}
        />
      </div>

      <Card className="p-3">
        <form className="mb-3 flex gap-2" onSubmit={submitSearch}>
          <Input
            name="q"
            value={searchDraft}
            onChange={(e) => setSearchDraft(e.target.value)}
            placeholder="Search by pandal name, code or organisation…"
            className="max-w-md"
          />
          <button
            type="submit"
            className="rounded-card bg-brand px-3 text-xs font-semibold text-cmd-bg hover:bg-brand-strong"
          >
            Search
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Chips
            label="Status"
            active={mismatch ? "MISMATCH" : status}
            options={[
              { value: "ALL", label: "All", href: href({ status: "ALL", mismatch: undefined }) },
              { value: "OPEN", label: "Live", href: href({ status: "OPEN", mismatch: undefined }) },
              ...Object.values(PANDAL_STATUS).map((s) => ({
                value: s,
                label: PANDAL_STATUS_LABELS[s],
                href: href({ status: s, mismatch: undefined }),
              })),
              {
                value: "MISMATCH",
                label: "Location mismatch",
                href: href({ status: "ALL", mismatch: "1" }),
              },
            ]}
          />
          <Chips
            label="Risk"
            active={risk}
            options={[
              { value: "ALL", label: "All", href: href({ risk: "ALL" }) },
              ...Object.values(RISK_LEVELS).map((r) => ({
                value: r,
                label: r,
                href: href({ risk: r }),
              })),
            ]}
          />
          <Chips
            label="Station"
            active={stationId}
            options={[
              { value: "ALL", label: "All", href: href({ station: "ALL" }) },
              ...stations.map((s) => ({
                value: s.id,
                label: s.name.replace(" Police Station", ""),
                href: href({ station: s.id }),
              })),
            ]}
          />
          <Chips
            label="Ward"
            active={ward}
            options={[
              { value: "ALL", label: "All", href: href({ ward: "ALL" }) },
              ...wards.map((w) => ({ value: w, label: w, href: href({ ward: w }) })),
            ]}
          />
        </div>
      </Card>

      <Card>
        {pandalsQuery.loading ? (
          <PageLoading />
        ) : pandalsQuery.error ? (
          <PageError message={pandalsQuery.error} onRetry={pandalsQuery.reload} />
        ) : pandals.length ? (
          <Table>
            <thead>
              <tr>
                <Th>Pandal</Th>
                <Th>Code</Th>
                <Th>Organisation</Th>
                <Th>Ward / Station</Th>
                <Th>Status</Th>
                <Th>Risk</Th>
                <Th>Open</Th>
                <Th>Crowd</Th>
                <Th>QR</Th>
              </tr>
            </thead>
            <tbody>
              {pandals.map((pandal) => (
                <Tr key={pandal.id}>
                  <Td className="max-w-64">
                    <Link
                      to={`/pandals/${pandal.id}`}
                      className="truncate font-medium text-cmd-text hover:text-brand"
                    >
                      {pandal.name}
                    </Link>
                    {pandal.locationMismatch ? (
                      <div className="text-[10px] uppercase tracking-wide text-status-crit">
                        Location mismatch
                      </div>
                    ) : null}
                  </Td>
                  <Td className="code-id text-cmd-dim">{pandal.pandalCode}</Td>
                  <Td className="max-w-48 truncate text-cmd-muted">
                    {pandal.organisation?.name ?? "—"}
                  </Td>
                  <Td className="text-cmd-muted">
                    <div>{pandal.location?.ward ?? "—"}</div>
                    <div className="text-[11px] text-cmd-dim">
                      {pandal.policeStation?.name ?? "—"}
                    </div>
                  </Td>
                  <Td>
                    <PandalStatusBadge status={pandal.status} />
                  </Td>
                  <Td>
                    <RiskBadge score={pandal.currentRiskScore} level={pandal.currentRiskLevel} />
                  </Td>
                  <Td>
                    {pandal.openComplaints ? (
                      <span className="font-semibold text-status-crit tabular">
                        {pandal.openComplaints}
                      </span>
                    ) : (
                      <span className="text-cmd-dim">0</span>
                    )}
                  </Td>
                  <Td className="tabular text-cmd-muted">
                    {pandal.expectedDailyFootfall.toLocaleString("en-IN")}
                  </Td>
                  <Td>
                    {pandal.qrStatus ? (
                      <Badge tone={pandal.qrStatus === "ACTIVE" ? "ok" : "crit"}>
                        {pandal.qrStatus}
                      </Badge>
                    ) : (
                      <span className="text-[11px] text-cmd-dim">—</span>
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState
            title="No pandal matches these filters"
            message="Clear the filters or widen the search."
          />
        )}
      </Card>

      <p className="text-[11px] text-cmd-dim">
        Showing {pandals.length} pandal(s) · {relativeTime(new Date())} refresh
      </p>
    </div>
  );
}

function Chips({
  label,
  active,
  options,
}: {
  label: string;
  active: string;
  options: Array<{ value: string; label: string; href: string }>;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="label-caps mr-1">{label}</span>
      {options.map((option) => (
        <Link
          key={option.value}
          to={option.href}
          className={`rounded border px-2 py-0.5 text-[11px] transition-colors ${
            active === option.value
              ? "border-brand bg-brand-soft/40 text-brand"
              : "border-cmd-border text-cmd-muted hover:border-cmd-border-strong hover:text-cmd-text"
          }`}
        >
          {option.label}
        </Link>
      ))}
    </div>
  );
}
