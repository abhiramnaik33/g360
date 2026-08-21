import type { Metadata } from "next";
import Link from "next/link";
import { requireCapability } from "@/lib/auth/rbac";
import { getFieldHome } from "@/lib/services/field";
import { InspectionResultBadge, RiskBadge } from "@/components/command/status";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { formatDistance, relativeTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Inspections" };
export const dynamic = "force-dynamic";

export default async function FieldInspectionsPage() {
  const user = await requireCapability("USE_FIELD_APP");
  const { nearby, myInspections } = await getFieldHome(user);
  const due = nearby.filter((p) => p.inspectionDue);

  return (
    <div className="space-y-3">
      <PageHeader
        title="Inspections"
        subtitle={`${due.length} due · ${myInspections.length} filed by you`}
      />

      <div className="label-caps">Due now</div>
      {due.length ? (
        due.map((pandal) => (
          <Card key={pandal.id} className="p-3">
            <div className="flex items-start gap-2.5">
              <RiskBadge score={pandal.riskScore} level={pandal.riskLevel} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-cmd-text">
                  {pandal.name}
                </div>
                <div className="text-[11px] text-cmd-dim">
                  {pandal.distanceM != null ? formatDistance(pandal.distanceM) : pandal.ward}
                  {pandal.lastInspectionAt
                    ? ` · last ${relativeTime(pandal.lastInspectionAt)}`
                    : " · never inspected"}
                </div>
              </div>
            </div>
            <Link
              href={`/officer/inspections/new?pandal=${pandal.id}`}
              className="mt-2.5 block rounded-card bg-brand py-2.5 text-center text-xs font-bold text-cmd-bg active:bg-brand-strong"
            >
              Start Inspection
            </Link>
          </Card>
        ))
      ) : (
        <EmptyState title="Nothing due in your beat" />
      )}

      <div className="label-caps pt-2">Filed by you</div>
      {myInspections.length ? (
        myInspections.map((inspection) => (
          <Card key={inspection.id}>
            <Link
              href={`/inspections/${inspection.id}`}
              className="block p-3 active:bg-cmd-surface-2"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="code-id text-cmd-dim">
                  {inspection.inspectionCode}
                </span>
                <InspectionResultBadge result={inspection.overallResult} />
                <span className="ml-auto text-[11px] text-cmd-dim">
                  {inspection.score}%
                </span>
              </div>
              <div className="mt-1 truncate text-sm text-cmd-text">
                {inspection.pandal.name}
              </div>
              <div className="text-[11px] text-cmd-dim">
                {inspection.completedAt
                  ? relativeTime(inspection.completedAt)
                  : inspection.status.replace("_", " ")}
              </div>
            </Link>
          </Card>
        ))
      ) : (
        <EmptyState title="You have not filed an inspection yet" />
      )}
    </div>
  );
}
