import { Link } from "react-router-dom";
import { InspectionResultBadge, RiskBadge } from "@/components/command/status";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { PageError, PageLoading } from "@/components/page-state";
import { useApi, useGeolocation, useTitle } from "@/lib/hooks";
import { query as toQuery } from "@/lib/api";
import { formatDistance, relativeTime } from "@/lib/utils";
import type { FieldHome } from "@/lib/types";

export default function FieldInspectionsPage() {
  useTitle("Inspections");
  const { position } = useGeolocation();

  const { data, loading, error, reload } = useApi<FieldHome>(
    `/field/home${toQuery({ lat: position?.lat, lng: position?.lng })}`,
  );

  if (loading) return <PageLoading />;
  if (error || !data) {
    return <PageError message={error ?? "Field data unavailable"} onRetry={reload} />;
  }

  const { nearby, myInspections } = data;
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
                <div className="truncate text-sm font-medium text-cmd-text">{pandal.name}</div>
                <div className="text-[11px] text-cmd-dim">
                  {pandal.distanceM != null ? formatDistance(pandal.distanceM) : pandal.ward}
                  {pandal.lastInspectionAt
                    ? ` · last ${relativeTime(pandal.lastInspectionAt)}`
                    : " · never inspected"}
                </div>
              </div>
            </div>
            <Link
              to={`/officer/inspections/new?pandal=${pandal.id}`}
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
              to={`/inspections/${inspection.id}`}
              className="block p-3 active:bg-cmd-surface-2"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="code-id text-cmd-dim">{inspection.inspectionCode}</span>
                <InspectionResultBadge result={inspection.overallResult ?? null} />
                <span className="ml-auto text-[11px] text-cmd-dim">{inspection.score}%</span>
              </div>
              <div className="mt-1 truncate text-sm text-cmd-text">
                {inspection.pandal?.name}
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
