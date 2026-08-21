import { Link, useParams } from "react-router-dom";
import { CheckCircle2, MinusCircle, XCircle } from "lucide-react";
import { InspectionResultBadge, RiskBadge } from "@/components/command/status";
import {
  Badge,
  Card,
  CardBody,
  CardHeader,
  DataList,
  EmptyState,
  PageHeader,
  ProgressBar,
} from "@/components/ui";
import { NotFound, PageLoading } from "@/components/page-state";
import { useApi, useTitle } from "@/lib/hooks";
import { CHECKLIST_CATEGORIES } from "@/lib/constants";
import { formatDateTime, formatDistance, formatMinutes, minutesBetween } from "@/lib/utils";
import type { Inspection } from "@/lib/types";

type InspectionDetail = Inspection & {
  complaint?: { id: string; complaintCode: string; category: string } | null;
};

export default function InspectionDetailPage() {
  const { id = "" } = useParams();
  const { data: inspection, loading, status } = useApi<InspectionDetail>(`/inspections/${id}`);

  useTitle(inspection?.inspectionCode ?? "Inspection");

  if (loading) return <PageLoading />;
  if (!inspection) {
    return (
      <NotFound
        title={status === 404 ? "Inspection not found" : "Could not load this inspection"}
        backTo="/inspections"
        backLabel="Back to inspections"
      />
    );
  }

  const items = inspection.items ?? [];
  const evidence = inspection.evidence ?? [];
  const failures = items.filter((item) => item.result === "NO");
  const durationMinutes = minutesBetween(inspection.startedAt, inspection.completedAt);

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumb={
          <div className="flex items-center gap-2 text-xs text-cmd-dim">
            <Link to="/inspections" className="hover:text-brand">
              Inspections
            </Link>
            <span>/</span>
            <span className="code-id">{inspection.inspectionCode}</span>
          </div>
        }
        title={inspection.pandal?.name ?? "Inspection"}
        subtitle={`${inspection.type.replace(/_/g, " ")} inspection · ${inspection.pandal?.location?.ward ?? "—"}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <InspectionResultBadge result={inspection.overallResult ?? null} />
            <Badge tone="neutral">{inspection.score}%</Badge>
            {inspection.criticalIssues > 0 ? (
              <Badge tone="crit" dot>
                {inspection.criticalIssues} critical
              </Badge>
            ) : null}
            {inspection.pandal ? (
              <RiskBadge
                score={inspection.pandal.currentRiskScore ?? 0}
                level={inspection.pandal.currentRiskLevel ?? "LOW"}
              />
            ) : null}
            <Link
              to={`/pandals/${inspection.pandal?.id}`}
              className="rounded-card border border-cmd-border-strong px-3 py-1.5 text-xs font-medium text-cmd-text hover:bg-cmd-surface-2"
            >
              Open Pandal 360
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {/* Checklist */}
          {CHECKLIST_CATEGORIES.map((category: { key: string; label: string }) => {
            const categoryItems = items.filter((item) => item.category === category.key);
            if (!categoryItems.length) return null;
            const categoryFailures = categoryItems.filter((i) => i.result === "NO").length;

            return (
              <Card key={category.key}>
                <CardHeader
                  title={category.label}
                  subtitle={`${categoryItems.length - categoryFailures} of ${categoryItems.length} satisfactory`}
                  action={
                    categoryFailures ? (
                      <Badge tone="crit">{categoryFailures} deficient</Badge>
                    ) : (
                      <Badge tone="ok">Clear</Badge>
                    )
                  }
                />
                <ul className="divide-y divide-cmd-border">
                  {categoryItems.map((item) => (
                    <li key={item.code} className="flex gap-2.5 px-4 py-2">
                      {item.result === "YES" ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-status-ok" />
                      ) : item.result === "NO" ? (
                        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-status-crit" />
                      ) : (
                        <MinusCircle className="mt-0.5 h-4 w-4 shrink-0 text-cmd-dim" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-sm text-cmd-text">{item.label}</div>
                        {item.remarks ? (
                          <div className="text-[11px] text-status-crit">{item.remarks}</div>
                        ) : null}
                      </div>
                      {item.severity !== "NONE" ? (
                        <Badge tone={item.severity === "CRITICAL" ? "crit" : "warn"}>
                          {item.severity}
                        </Badge>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}

          {/* Evidence */}
          <Card>
            <CardHeader
              title="Evidence"
              subtitle={`${evidence.length} photograph(s), GPS and time stamped`}
            />
            <CardBody>
              {evidence.length ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {evidence.map((file) => (
                    <figure
                      key={file.id}
                      className="overflow-hidden rounded-card border border-cmd-border"
                    >
                      <img
                        src={file.filePath}
                        alt={file.caption ?? file.fileName}
                        className="h-36 w-full bg-cmd-surface-3 object-cover"
                      />
                      <figcaption className="px-2 py-1.5 text-[10px] text-cmd-dim">
                        {formatDateTime(file.capturedAt)}
                        {file.latitude
                          ? ` · ${file.latitude.toFixed(4)}, ${file.longitude?.toFixed(4)}`
                          : ""}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              ) : (
                <EmptyState title="No photographs were filed with this inspection" />
              )}
            </CardBody>
          </Card>
        </div>

        {/* Right column */}
        <div className="space-y-4">
          <Card>
            <CardHeader title="Result" />
            <CardBody className="space-y-3">
              <div>
                <div className="flex items-baseline justify-between">
                  <span className="label-caps">Checklist Score</span>
                  <span className="text-2xl font-bold tabular text-cmd-text">
                    {inspection.score}%
                  </span>
                </div>
                <ProgressBar
                  value={inspection.score}
                  tone={
                    inspection.overallResult === "FAIL"
                      ? "crit"
                      : inspection.overallResult === "PASS"
                        ? "ok"
                        : "warn"
                  }
                  className="mt-1.5"
                />
              </div>

              <DataList
                columns={1}
                items={[
                  {
                    label: "Overall Result",
                    value: <InspectionResultBadge result={inspection.overallResult ?? null} />,
                  },
                  {
                    label: "Deficiencies",
                    value: `${failures.length} (${inspection.criticalIssues} critical)`,
                  },
                  { label: "Started", value: formatDateTime(inspection.startedAt) },
                  { label: "Completed", value: formatDateTime(inspection.completedAt) },
                  { label: "Duration", value: formatMinutes(durationMinutes) },
                  {
                    label: "Officer",
                    value: `${inspection.officer?.name ?? "—"}${inspection.officer?.badgeNumber ? ` · ${inspection.officer.badgeNumber}` : ""}`,
                  },
                ]}
              />

              {inspection.remarks ? (
                <div>
                  <div className="label-caps">Officer Remarks</div>
                  <p className="mt-1 text-sm text-cmd-text">{inspection.remarks}</p>
                </div>
              ) : null}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Location Verification" />
            <CardBody>
              {inspection.locationVerified ? (
                <>
                  <div
                    className={`rounded-card border px-3 py-2 text-xs ${
                      inspection.locationMismatchM && inspection.locationMismatchM > 100
                        ? "border-status-crit/40 bg-status-crit-soft text-status-crit"
                        : "border-status-ok/40 bg-status-ok-soft text-status-ok"
                    }`}
                  >
                    {inspection.locationMismatchM != null
                      ? inspection.locationMismatchM > 100
                        ? `Location mismatch — ${formatDistance(inspection.locationMismatchM)} from the approved point`
                        : `Verified — ${formatDistance(inspection.locationMismatchM)} from the approved point`
                      : "Verified"}
                  </div>
                  <DataList
                    className="mt-3"
                    columns={1}
                    items={[
                      {
                        label: "Officer GPS",
                        value: (
                          <span className="tabular">
                            {inspection.latitude?.toFixed(6)}, {inspection.longitude?.toFixed(6)}
                          </span>
                        ),
                      },
                      {
                        label: "Approved Point",
                        value: (
                          <span className="tabular">
                            {inspection.pandal?.location?.latitude.toFixed(6)},{" "}
                            {inspection.pandal?.location?.longitude.toFixed(6)}
                          </span>
                        ),
                      },
                    ]}
                  />
                </>
              ) : (
                <p className="text-xs text-cmd-dim">
                  GPS was not available when this inspection was filed.
                </p>
              )}
            </CardBody>
          </Card>

          {inspection.complaint ? (
            <Card>
              <CardHeader title="Triggered By" />
              <CardBody>
                <Link
                  to={`/complaints/${inspection.complaint.id}`}
                  className="code-id text-brand hover:underline"
                >
                  {inspection.complaint.complaintCode}
                </Link>
                <p className="mt-1 text-xs text-cmd-muted">{inspection.complaint.category}</p>
              </CardBody>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
