import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ClipboardCheck,
  ExternalLink,
  MapPin,
  QrCode,
  Waves,
} from "lucide-react";
import { requireCapability } from "@/lib/auth/rbac";
import { getPandal360 } from "@/lib/services/pandal";
import { getMapPayload } from "@/lib/services/map";
import { CommandMap } from "@/components/map/command-map";
import { Timeline } from "@/components/command/timeline";
import { RiskPanel } from "@/components/command/risk-panel";
import { PandalActions } from "@/components/command/pandal-actions";
import {
  ApprovalStatusBadge,
  ComplaintStatusBadge,
  ImmersionStatusBadge,
  InspectionResultBadge,
  PandalStatusBadge,
  PriorityBadge,
  RiskMeter,
  SlaBadge,
} from "@/components/command/status";
import {
  Badge,
  Card,
  CardBody,
  CardHeader,
  DataList,
  EmptyState,
} from "@/components/ui";
import {
  COMPLAINT_CATEGORY_LABELS,
  DEPARTMENT_LABELS,
  DOCUMENT_TYPE_LABELS,
  ROAD_TYPE_LABELS,
  VEHICLE_TYPE_LABELS,
  type ComplaintCategory,
  type DepartmentCode,
  type DocumentType,
  type RoadType,
} from "@/lib/constants/domain";
import { formatDate, formatDateTime, relativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata(
  props: PageProps<"/pandals/[id]">,
): Promise<Metadata> {
  const { id } = await props.params;
  const user = await requireCapability("VIEW_ALL_PANDALS");
  const data = await getPandal360(id, user);
  return { title: data ? data.pandal.name : "Pandal" };
}

export default async function Pandal360Page(props: PageProps<"/pandals/[id]">) {
  const { id } = await props.params;
  const user = await requireCapability("VIEW_ALL_PANDALS");
  const data = await getPandal360(id, user);
  if (!data) notFound();

  const {
    pandal,
    approvalsByDepartment,
    riskFactors,
    riskHistory,
    openComplaintCount,
    totalComplaintCount,
    lastCompletedInspection,
    inspectionDue,
    permissionExpired,
  } = data;

  const location = pandal.location;
  const mapData = location
    ? await getMapPayload(user)
    : null;

  const approvedCount = approvalsByDepartment.filter(
    (a) => a.status === "APPROVED",
  ).length;

  return (
    <div className="space-y-4">
      {/* ================= HEADER ================= */}
      <Card>
        <CardBody className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="mb-1 flex items-center gap-2 text-xs text-cmd-dim">
              <Link href="/pandals" className="hover:text-brand">
                Pandals
              </Link>
              <span>/</span>
              <span className="code-id">{pandal.pandalCode}</span>
            </div>

            <h1 className="text-2xl font-semibold tracking-tight text-cmd-text">
              {pandal.name}
            </h1>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <PandalStatusBadge status={pandal.status} />
              {permissionExpired ? (
                <Badge tone="crit" dot>
                  Permission expired
                </Badge>
              ) : null}
              {pandal.locationMismatch ? (
                <Badge tone="crit" dot>
                  Location mismatch
                </Badge>
              ) : null}
              {openComplaintCount > 0 ? (
                <Badge tone="crit" dot>
                  {openComplaintCount} open complaint
                  {openComplaintCount > 1 ? "s" : ""}
                </Badge>
              ) : null}
              {inspectionDue ? (
                <Badge tone="warn" dot>
                  Inspection due
                </Badge>
              ) : null}
              <Badge tone="neutral">
                {approvedCount}/5 departments cleared
              </Badge>
            </div>

            <p className="mt-2 text-sm text-cmd-muted">
              {pandal.organisation.name} · {location?.ward ?? "—"} ·{" "}
              {pandal.policeStation?.name ?? "Unassigned station"}
            </p>
          </div>

          <div className="flex flex-col items-end gap-3">
            <RiskMeter
              score={pandal.currentRiskScore}
              level={pandal.currentRiskLevel}
            />
            <PandalActions
              pandalId={pandal.id}
              status={pandal.status}
              hasQr={!!pandal.qrIdentity}
              canActivate={
                user.role === "SUPER_ADMIN" || user.role === "POLICE_OFFICER"
              }
            />
          </div>
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* ================= LEFT COLUMN ================= */}
        <div className="space-y-4 xl:col-span-2">
          {/* ---- LOCATION ---- */}
          <Card className="overflow-hidden">
            <CardHeader
              title="Location"
              subtitle={location?.address ?? "No location recorded"}
              action={
                location ? (
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${location.latitude},${location.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    Navigate
                  </a>
                ) : null
              }
            />
            {location && mapData ? (
              <>
                <CommandMap
                  data={mapData}
                  height="280px"
                  showFilters={false}
                  initialLayers={["pandals", "resources", "traffic"]}
                  focus={{ lat: location.latitude, lng: location.longitude, zoom: 16 }}
                  className="rounded-none border-0 border-b border-cmd-border"
                />
                <CardBody>
                  <DataList
                    columns={3}
                    items={[
                      { label: "Latitude", value: <span className="tabular">{location.latitude.toFixed(6)}</span> },
                      { label: "Longitude", value: <span className="tabular">{location.longitude.toFixed(6)}</span> },
                      { label: "Ward", value: location.ward },
                      { label: "Police Station", value: location.policeStationName ?? "—" },
                      { label: "Beat", value: location.beat ?? "—" },
                      { label: "Zone", value: location.zone ?? "—" },
                      { label: "Road Type", value: ROAD_TYPE_LABELS[location.roadType as RoadType] ?? location.roadType },
                      { label: "Access Width", value: location.accessWidthM ? `${location.accessWidthM} m` : "—" },
                      { label: "Landmark", value: location.landmark ?? "—" },
                    ]}
                  />

                  {pandal.locationMismatch && location.mismatchDistanceM ? (
                    <div className="mt-3 rounded-card border border-status-crit/40 bg-status-crit-soft px-3 py-2">
                      <p className="text-xs font-semibold text-status-crit">
                        Location mismatch — physical pandal is{" "}
                        {location.mismatchDistanceM} m from the approved point
                      </p>
                      <p className="mt-0.5 text-[11px] text-cmd-muted">
                        Verified {formatDateTime(location.verifiedAt)} at{" "}
                        {location.verifiedLatitude?.toFixed(5)},{" "}
                        {location.verifiedLongitude?.toFixed(5)}
                      </p>
                    </div>
                  ) : null}

                  {location.nearSensitiveLocation ? (
                    <p className="mt-3 rounded-card border border-status-warn/40 bg-status-warn-soft px-3 py-2 text-xs text-status-warn">
                      Sensitive location — {location.sensitiveLocationNote}
                    </p>
                  ) : null}
                </CardBody>
              </>
            ) : (
              <EmptyState title="No location recorded for this pandal" />
            )}
          </Card>

          {/* ---- PERMISSION ---- */}
          <Card>
            <CardHeader
              title="Permission & Department Approvals"
              subtitle={
                pandal.application
                  ? `Application ${pandal.application.applicationCode}`
                  : "No application on record"
              }
              action={
                pandal.application ? (
                  <Link
                    href={`/pandals/applications/${pandal.application.id}`}
                    className="text-xs font-medium text-brand hover:underline"
                  >
                    Open application →
                  </Link>
                ) : null
              }
            />
            <CardBody className="space-y-3">
              <DataList
                columns={3}
                items={[
                  { label: "Permission From", value: formatDate(pandal.permissionValidFrom) },
                  {
                    label: "Permission To",
                    value: (
                      <span className={permissionExpired ? "text-status-crit" : undefined}>
                        {formatDate(pandal.permissionValidTo)}
                      </span>
                    ),
                  },
                  { label: "Activated", value: formatDateTime(pandal.activatedAt) },
                ]}
              />

              <div className="divide-y divide-cmd-border rounded-card border border-cmd-border">
                {approvalsByDepartment.map((approval) => (
                  <div
                    key={approval.code}
                    className="flex flex-wrap items-start gap-3 px-3 py-2.5"
                  >
                    <div className="w-32 shrink-0">
                      <div className="text-sm font-medium text-cmd-text">
                        {DEPARTMENT_LABELS[approval.code as DepartmentCode]}
                      </div>
                      <div className="text-[11px] text-cmd-dim">
                        {approval.officer
                          ? `${approval.officer}`
                          : "Awaiting officer"}
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <ApprovalStatusBadge status={approval.status} />
                      {approval.remarks ? (
                        <p className="mt-1 text-xs text-cmd-muted">
                          {approval.remarks}
                        </p>
                      ) : null}
                      {approval.conditions ? (
                        <p className="mt-1 text-[11px] text-cmd-dim">
                          <span className="text-brand">Condition:</span>{" "}
                          {approval.conditions}
                        </p>
                      ) : null}
                    </div>
                    <div className="shrink-0 text-[11px] text-cmd-dim">
                      {approval.decidedAt ? formatDateTime(approval.decidedAt) : "—"}
                    </div>
                  </div>
                ))}
              </div>

              {pandal.application?.documents.length ? (
                <div>
                  <div className="label-caps mb-1.5">Documents</div>
                  <div className="flex flex-wrap gap-1.5">
                    {pandal.application.documents.map((doc) => (
                      <Badge
                        key={doc.id}
                        tone={doc.verified ? "ok" : "idle"}
                        dot
                      >
                        {DOCUMENT_TYPE_LABELS[doc.type as DocumentType] ?? doc.type}
                      </Badge>
                    ))}
                  </div>
                </div>
              ) : null}
            </CardBody>
          </Card>

          {/* ---- SAFETY + OPERATIONS ---- */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card>
              <CardHeader title="Safety" subtitle="As declared and verified" />
              <CardBody>
                <DataList
                  columns={2}
                  items={[
                    { label: "Fire Extinguishers", value: String(pandal.fireExtinguishers) },
                    { label: "Fire NOC", value: pandal.fireNocNumber ?? "Not recorded" },
                    { label: "Emergency Exits", value: String(pandal.emergencyExits) },
                    { label: "CCTV Cameras", value: String(pandal.cctvCameras) },
                    { label: "Electrical Load", value: pandal.electricalLoadKw ? `${pandal.electricalLoadKw} kW` : "—" },
                    { label: "Contractor", value: pandal.electricalContractor ?? "Not recorded" },
                    { label: "First Aid", value: pandal.firstAidAvailable ? "Available" : "Not available" },
                    { label: "Drinking Water", value: pandal.drinkingWaterAvailable ? "Available" : "Not available" },
                  ]}
                />
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Operations" subtitle="Crowd, timing and volunteers" />
              <CardBody>
                <DataList
                  columns={2}
                  items={[
                    { label: "Expected Crowd", value: `${pandal.expectedDailyFootfall.toLocaleString("en-IN")} / day` },
                    { label: "Peak Hours", value: pandal.peakHoursStart ? `${pandal.peakHoursStart} – ${pandal.peakHoursEnd}` : "—" },
                    { label: "Sound System", value: pandal.soundSystemUsed ? `${pandal.soundStartTime} – ${pandal.soundEndTime}` : "Not used" },
                    { label: "Volunteers", value: String(pandal.volunteerCount) },
                    { label: "Pandal Size", value: pandal.pandalSizeSqm ? `${pandal.pandalSizeSqm} m²` : "—" },
                    { label: "Idol Height", value: pandal.idolHeightFt ? `${pandal.idolHeightFt} ft` : "—" },
                    { label: "Festival", value: `${formatDate(pandal.festivalStartDate)} – ${formatDate(pandal.festivalEndDate)}` },
                    { label: "Organiser", value: pandal.organisation.presidentName },
                  ]}
                />
              </CardBody>
            </Card>
          </div>

          {/* ---- COMPLAINTS ---- */}
          <Card>
            <CardHeader
              title="Complaints"
              subtitle={`${openComplaintCount} open of ${totalComplaintCount} total`}
              action={
                <Link
                  href={`/complaints?pandal=${pandal.id}`}
                  className="text-xs font-medium text-brand hover:underline"
                >
                  All complaints →
                </Link>
              }
            />
            {pandal.complaints.length ? (
              <ul className="divide-y divide-cmd-border">
                {pandal.complaints.map((complaint) => (
                  <li key={complaint.id}>
                    <Link
                      href={`/complaints/${complaint.id}`}
                      className="block px-4 py-2.5 hover:bg-cmd-surface-2"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="code-id text-cmd-muted">
                          {complaint.complaintCode}
                        </span>
                        <PriorityBadge priority={complaint.priority} />
                        <ComplaintStatusBadge status={complaint.status} />
                        <span className="ml-auto">
                          <SlaBadge
                            dueAt={complaint.slaDueAt}
                            resolvedAt={complaint.resolvedAt}
                            breached={complaint.slaBreached}
                          />
                        </span>
                      </div>
                      <p className="mt-1 truncate text-sm text-cmd-text">
                        {COMPLAINT_CATEGORY_LABELS[complaint.category as ComplaintCategory] ?? complaint.category}
                        {" — "}
                        <span className="text-cmd-muted">{complaint.description}</span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-cmd-dim">
                        {relativeTime(complaint.reportedAt)}
                        {complaint.assignments[0]
                          ? ` · ${complaint.assignments[0].assignedTo.name}`
                          : " · unassigned"}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No complaints against this pandal" />
            )}
          </Card>

          {/* ---- INSPECTIONS ---- */}
          <Card>
            <CardHeader
              title="Inspections"
              subtitle={
                lastCompletedInspection
                  ? `Last inspected ${relativeTime(lastCompletedInspection.completedAt)}`
                  : "Never inspected"
              }
              action={
                <Link
                  href={`/inspections/new?pandal=${pandal.id}`}
                  className="flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  New inspection
                </Link>
              }
            />
            {pandal.inspections.length ? (
              <ul className="divide-y divide-cmd-border">
                {pandal.inspections.map((inspection) => (
                  <li key={inspection.id}>
                    <Link
                      href={`/inspections/${inspection.id}`}
                      className="flex flex-wrap items-center gap-3 px-4 py-2.5 hover:bg-cmd-surface-2"
                    >
                      <span className="code-id text-cmd-muted">
                        {inspection.inspectionCode}
                      </span>
                      <InspectionResultBadge result={inspection.overallResult} />
                      <span className="text-xs text-cmd-muted">
                        {inspection.score}% · {inspection._count.items} checks ·{" "}
                        {inspection._count.evidence} photo(s)
                      </span>
                      <span className="ml-auto text-[11px] text-cmd-dim">
                        {inspection.officer.name} ·{" "}
                        {formatDateTime(inspection.completedAt ?? inspection.createdAt)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                title="No inspection has been recorded"
                message="This raises the risk score until a beat officer completes one."
              />
            )}
          </Card>
        </div>

        {/* ================= RIGHT COLUMN ================= */}
        <div className="space-y-4">
          {/* ---- LIVE STATUS ---- */}
          <Card>
            <CardHeader title="Live Status" />
            <CardBody>
              <DataList
                columns={1}
                items={[
                  {
                    label: "Open Complaints",
                    value: (
                      <span className={openComplaintCount ? "font-semibold text-status-crit" : "text-status-ok"}>
                        {openComplaintCount}
                      </span>
                    ),
                  },
                  {
                    label: "Last Inspection",
                    value: lastCompletedInspection
                      ? `${formatDateTime(lastCompletedInspection.completedAt)}`
                      : "Never",
                  },
                  {
                    label: "Inspection Status",
                    value: (
                      <span className={inspectionDue ? "text-status-warn" : "text-status-ok"}>
                        {inspectionDue ? "Due" : "Current"}
                      </span>
                    ),
                  },
                  {
                    label: "Inspection Result",
                    value: (
                      <InspectionResultBadge
                        result={lastCompletedInspection?.overallResult ?? null}
                      />
                    ),
                  },
                ]}
              />
            </CardBody>
          </Card>

          {/* ---- RISK ---- */}
          <RiskPanel
            score={pandal.currentRiskScore}
            level={pandal.currentRiskLevel}
            factors={riskFactors}
            history={riskHistory.map((r) => ({
              score: r.score,
              at: r.computedAt.toISOString(),
            }))}
          />

          {/* ---- QR IDENTITY ---- */}
          <Card>
            <CardHeader
              title="QR Identity"
              subtitle={
                pandal.qrIdentity
                  ? `Version ${pandal.qrIdentity.version} · ${pandal.qrIdentity.scanCount} scans`
                  : "Not yet generated"
              }
              action={<QrCode className="h-4 w-4 text-cmd-dim" />}
            />
            <CardBody>
              {pandal.qrIdentity ? (
                <div className="flex items-start gap-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={pandal.qrIdentity.qrDataUrl}
                    alt={`QR code for ${pandal.pandalCode}`}
                    className="h-28 w-28 shrink-0 rounded bg-white p-1.5"
                  />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Badge
                      tone={pandal.qrIdentity.status === "ACTIVE" ? "ok" : "crit"}
                      dot
                    >
                      {pandal.qrIdentity.status}
                    </Badge>
                    <p className="text-[11px] text-cmd-dim">
                      Last scanned{" "}
                      {pandal.qrIdentity.lastScannedAt
                        ? relativeTime(pandal.qrIdentity.lastScannedAt)
                        : "never"}
                    </p>
                    <Link
                      href={pandal.qrIdentity.publicPath}
                      target="_blank"
                      className="flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open citizen page
                    </Link>
                  </div>
                </div>
              ) : (
                <EmptyState
                  title="No QR issued"
                  message="A QR identity is generated automatically when the permission is activated."
                />
              )}
            </CardBody>
          </Card>

          {/* ---- IMMERSION ---- */}
          <Card>
            <CardHeader
              title="Immersion"
              action={<Waves className="h-4 w-4 text-cmd-dim" />}
            />
            <CardBody>
              {pandal.immersionPlan ? (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="code-id text-cmd-muted">
                      {pandal.immersionPlan.immersionCode}
                    </span>
                    <ImmersionStatusBadge status={pandal.immersionPlan.status} />
                  </div>
                  <DataList
                    columns={1}
                    items={[
                      { label: "Date", value: formatDate(pandal.immersionPlan.requestedDate) },
                      {
                        label: "Vehicle",
                        value: `${VEHICLE_TYPE_LABELS[pandal.immersionPlan.vehicleType] ?? pandal.immersionPlan.vehicleType}${pandal.immersionPlan.vehicleNumber ? ` · ${pandal.immersionPlan.vehicleNumber}` : ""}`,
                      },
                      {
                        label: "Slot",
                        value: pandal.immersionPlan.slot
                          ? `${pandal.immersionPlan.slot.startTime}–${pandal.immersionPlan.slot.endTime} · ${pandal.immersionPlan.slot.immersionPointName}`
                          : "Not allocated",
                      },
                      {
                        label: "Route",
                        value: pandal.immersionPlan.routeDistanceKm
                          ? `${pandal.immersionPlan.routeDistanceKm} km · ${pandal.immersionPlan.holdingAreaName ?? "—"}`
                          : "Not assigned",
                      },
                      { label: "Persons", value: String(pandal.immersionPlan.personCount) },
                      {
                        label: "Escort",
                        value: pandal.immersionPlan.escortRequired ? "Required" : "Not required",
                      },
                    ]}
                  />
                  <Link
                    href={`/immersion/${pandal.immersionPlan.id}`}
                    className="block text-xs font-medium text-brand hover:underline"
                  >
                    Manage immersion →
                  </Link>
                </div>
              ) : (
                <EmptyState title="Immersion not registered" />
              )}
            </CardBody>
          </Card>

          {/* ---- ACTIVITY TIMELINE ---- */}
          <Card>
            <CardHeader
              title="Activity Timeline"
              subtitle="Complete audit trail for this pandal"
            />
            <CardBody className="max-h-[520px] overflow-y-auto">
              <Timeline
                entries={pandal.auditLogs.map((log) => ({
                  id: log.id,
                  action: log.action,
                  summary: log.summary,
                  actorName: log.actorName,
                  actorRole: log.actorRole,
                  departmentCode: log.departmentCode,
                  createdAt: log.createdAt,
                }))}
              />
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
