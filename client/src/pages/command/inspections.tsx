import { Link } from "react-router-dom";
import { InspectionResultBadge, RiskBadge } from "@/components/command/status";
import { StatTile } from "@/components/command/kpi";
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  Table,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import { PageError, PageLoading } from "@/components/page-state";
import { useApi, useTitle } from "@/lib/hooks";
import { INSPECTION_DUE_DAYS } from "@/lib/constants";
import { formatDateTime, relativeTime } from "@/lib/utils";
import type { Inspection, PandalRow } from "@/lib/types";

type InspectionsBoard = {
  inspections: Inspection[];
  due: PandalRow[];
  coverage: number;
  livePandalCount: number;
  byResult: Array<{ result: string; count: number }>;
};

export default function InspectionsPage() {
  useTitle("Inspections");
  const { data, loading, error, reload } = useApi<InspectionsBoard>("/inspections");

  if (loading) return <PageLoading />;
  if (error || !data) {
    return <PageError message={error ?? "Inspections unavailable"} onRetry={reload} />;
  }

  const { inspections, due, coverage, livePandalCount, byResult } = data;
  const inspectedCount = Math.max(0, livePandalCount - due.length);
  const resultCount = (key: string) => byResult.find((r) => r.result === key)?.count ?? 0;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Inspections"
        subtitle={`Field safety inspections · a pandal is due again after ${INSPECTION_DUE_DAYS} days`}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatTile label="Total Recorded" value={inspections.length} />
        <StatTile
          label="Coverage"
          value={`${coverage}%`}
          tone={coverage >= 80 ? "ok" : coverage >= 50 ? "warn" : "crit"}
          hint={`${inspectedCount}/${livePandalCount} live pandals`}
        />
        <StatTile label="Due Now" value={due.length} tone={due.length ? "warn" : "ok"} />
        <StatTile label="Passed" value={resultCount("PASS")} tone="ok" />
        <StatTile
          label="Failed"
          value={resultCount("FAIL")}
          tone={resultCount("FAIL") ? "crit" : "ok"}
        />
      </div>

      {/* Due queue — the actionable half of this screen */}
      <Card>
        <CardHeader
          title="Inspection Due"
          subtitle={`${due.length} live pandal(s) not inspected in the last ${INSPECTION_DUE_DAYS} days`}
        />
        {due.length ? (
          <ul className="divide-y divide-cmd-border">
            {due.slice(0, 12).map((pandal) => (
              <li key={pandal.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                <RiskBadge score={pandal.currentRiskScore} level={pandal.currentRiskLevel} />
                <div className="min-w-0 flex-1">
                  <Link
                    to={`/pandals/${pandal.id}`}
                    className="block truncate text-sm text-cmd-text hover:text-brand"
                  >
                    {pandal.name}
                  </Link>
                  <div className="text-[11px] text-cmd-dim">
                    {pandal.location?.ward} · {pandal.policeStation?.name}
                  </div>
                </div>
                {pandal.openComplaints ? (
                  <Badge tone="crit">{pandal.openComplaints} open</Badge>
                ) : null}
                <Link
                  to={`/officer/inspections/new?pandal=${pandal.id}`}
                  className="shrink-0 rounded-card bg-brand px-3 py-1.5 text-xs font-semibold text-cmd-bg hover:bg-brand-strong"
                >
                  Inspect
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title="Every live pandal has a current inspection"
            message="Nothing is overdue."
          />
        )}
      </Card>

      <Card>
        <CardHeader title="Inspection Records" subtitle="Most recent first" />
        {inspections.length ? (
          <Table>
            <thead>
              <tr>
                <Th>Code</Th>
                <Th>Pandal</Th>
                <Th>Type</Th>
                <Th>Result</Th>
                <Th>Score</Th>
                <Th>Critical</Th>
                <Th>Officer</Th>
                <Th>Evidence</Th>
                <Th>Completed</Th>
              </tr>
            </thead>
            <tbody>
              {inspections.map((inspection) => (
                <Tr key={inspection.id}>
                  <Td>
                    <Link
                      to={`/inspections/${inspection.id}`}
                      className="code-id text-brand hover:underline"
                    >
                      {inspection.inspectionCode}
                    </Link>
                  </Td>
                  <Td className="max-w-56">
                    <Link
                      to={`/pandals/${inspection.pandal?.id}`}
                      className="truncate text-cmd-text hover:text-brand"
                    >
                      {inspection.pandal?.name}
                    </Link>
                    <div className="text-[11px] text-cmd-dim">
                      {inspection.pandal?.location?.ward}
                    </div>
                  </Td>
                  <Td className="text-[11px] text-cmd-muted">
                    {inspection.type.replace(/_/g, " ")}
                  </Td>
                  <Td>
                    <InspectionResultBadge result={inspection.overallResult ?? null} />
                  </Td>
                  <Td className="tabular text-cmd-text">{inspection.score}%</Td>
                  <Td>
                    {inspection.criticalIssues ? (
                      <span className="font-semibold text-status-crit tabular">
                        {inspection.criticalIssues}
                      </span>
                    ) : (
                      <span className="text-cmd-dim">0</span>
                    )}
                  </Td>
                  <Td className="text-cmd-muted">{inspection.officer?.name}</Td>
                  <Td className="text-[11px] text-cmd-dim">
                    {inspection.evidenceCount ?? 0} photo(s)
                  </Td>
                  <Td className="whitespace-nowrap text-[11px] text-cmd-dim">
                    {inspection.completedAt
                      ? `${formatDateTime(inspection.completedAt)} · ${relativeTime(inspection.completedAt)}`
                      : inspection.status}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState title="No inspection has been recorded yet" />
        )}
      </Card>
    </div>
  );
}
