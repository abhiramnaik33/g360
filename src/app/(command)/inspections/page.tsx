import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireCapability, pandalScopeFilter } from "@/lib/auth/rbac";
import { listPandals } from "@/lib/services/pandal";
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
import { INSPECTION_DUE_DAYS } from "@/lib/constants/domain";
import { formatDateTime, relativeTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Inspections" };
export const dynamic = "force-dynamic";

export default async function InspectionsPage() {
  const user = await requireCapability("VIEW_INSPECTIONS");
  const scope = pandalScopeFilter(user);
  // Server component: the due-window cutoff is computed once per request.
  // eslint-disable-next-line react-hooks/purity
  const cutoff = new Date(Date.now() - INSPECTION_DUE_DAYS * 86_400_000);

  const [inspections, livePandals, byResult] = await Promise.all([
    prisma.safetyInspection.findMany({
      where: Object.keys(scope).length ? { pandal: scope } : {},
      include: {
        pandal: {
          select: {
            id: true,
            name: true,
            pandalCode: true,
            location: { select: { ward: true } },
          },
        },
        officer: { select: { name: true } },
        _count: { select: { items: true, evidence: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    listPandals(user, { status: "OPEN" }),
    prisma.safetyInspection.groupBy({
      by: ["overallResult"],
      where: { status: "COMPLETED" },
      _count: true,
    }),
  ]);

  // Coverage: which live pandals have not been inspected inside the window?
  const inspectedRecently = new Set(
    inspections
      .filter((i) => i.status === "COMPLETED" && i.completedAt && i.completedAt >= cutoff)
      .map((i) => i.pandalId),
  );
  const due = livePandals.filter((p) => !inspectedRecently.has(p.id));
  const coverage = livePandals.length
    ? Math.round((inspectedRecently.size / livePandals.length) * 100)
    : 0;

  const resultCount = (key: string) =>
    byResult.find((r) => r.overallResult === key)?._count ?? 0;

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
          hint={`${inspectedRecently.size}/${livePandals.length} live pandals`}
        />
        <StatTile label="Due Now" value={due.length} tone={due.length ? "warn" : "ok"} />
        <StatTile label="Passed" value={resultCount("PASS")} tone="ok" />
        <StatTile label="Failed" value={resultCount("FAIL")} tone={resultCount("FAIL") ? "crit" : "ok"} />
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
              <li
                key={pandal.id}
                className="flex flex-wrap items-center gap-3 px-4 py-2.5"
              >
                <RiskBadge
                  score={pandal.currentRiskScore}
                  level={pandal.currentRiskLevel}
                />
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/pandals/${pandal.id}`}
                    className="block truncate text-sm text-cmd-text hover:text-brand"
                  >
                    {pandal.name}
                  </Link>
                  <div className="text-[11px] text-cmd-dim">
                    {pandal.location?.ward} · {pandal.policeStation?.name}
                  </div>
                </div>
                {pandal._count.complaints ? (
                  <Badge tone="crit">{pandal._count.complaints} open</Badge>
                ) : null}
                <Link
                  href={`/officer/inspections/new?pandal=${pandal.id}`}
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
                      href={`/inspections/${inspection.id}`}
                      className="code-id text-brand hover:underline"
                    >
                      {inspection.inspectionCode}
                    </Link>
                  </Td>
                  <Td className="max-w-56">
                    <Link
                      href={`/pandals/${inspection.pandal.id}`}
                      className="truncate text-cmd-text hover:text-brand"
                    >
                      {inspection.pandal.name}
                    </Link>
                    <div className="text-[11px] text-cmd-dim">
                      {inspection.pandal.location?.ward}
                    </div>
                  </Td>
                  <Td className="text-[11px] text-cmd-muted">
                    {inspection.type.replace(/_/g, " ")}
                  </Td>
                  <Td>
                    <InspectionResultBadge result={inspection.overallResult} />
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
                  <Td className="text-cmd-muted">{inspection.officer.name}</Td>
                  <Td className="text-[11px] text-cmd-dim">
                    {inspection._count.evidence} photo(s)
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
