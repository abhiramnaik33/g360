import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { FileText } from "lucide-react";
import { ApprovalDecision } from "@/components/command/approval-decision";
import { HostDecision } from "@/components/command/host-decision";
import {
  ApplicationStatusBadge,
  ApprovalStatusBadge,
  PandalStatusBadge,
  RiskBadge,
} from "@/components/command/status";
import {
  Badge,
  Card,
  CardBody,
  CardHeader,
  DataList,
  EmptyState,
  PageHeader,
} from "@/components/ui";
import { NotFound, PageLoading } from "@/components/page-state";
import { postEnvelope } from "@/lib/api";
import { useApi, useTitle } from "@/lib/hooks";
import { useUser } from "@/lib/session";
import { can } from "@/lib/rbac";
import {
  DEPARTMENT_LABELS,
  DEPARTMENT_ORDER,
  DOCUMENT_TYPE_LABELS,
  REQUIRED_DOCUMENT_TYPES,
  ROAD_TYPE_LABELS,
  ROLES,
  type DepartmentCode,
  type DocumentType,
  type RoadType,
} from "@/lib/constants";
import { formatDate, formatDateTime } from "@/lib/utils";
import type { Application, ApprovalSummary } from "@/lib/types";

type ApplicationReview = {
  application: Application;
  approvalsByDepartment: ApprovalSummary[];
};

export default function ApplicationReviewPage() {
  const { id = "" } = useParams();
  const user = useUser();

  const { data, loading, status } = useApi<ApplicationReview>(`/applications/${id}`);

  // Opening the file is what moves it into review.
  useEffect(() => {
    if (!id) return;
    void postEnvelope(`/applications/${id}/review`, { action: "START_REVIEW" });
  }, [id]);

  useTitle(data?.application.applicationCode ?? "Application");

  if (loading) return <PageLoading />;
  if (!data) {
    return (
      <NotFound
        title={status === 404 ? "Application not found" : "Could not load this application"}
        backTo="/approvals"
        backLabel="Back to approvals"
      />
    );
  }

  const { application, approvalsByDepartment } = data;
  const pandal = application.pandal;
  const organisation = application.organisation;
  const documents = application.documents ?? [];
  const messages = application.messages ?? [];

  /** Which department may this officer decide for? */
  const decidableDepartments = (() => {
    if (user.role === ROLES.SUPER_ADMIN || user.role === ROLES.POLICE_OFFICER) {
      return DEPARTMENT_ORDER;
    }
    if (user.role === ROLES.TRAFFIC_OFFICER) return ["TRAFFIC"] as DepartmentCode[];
    if (user.role === ROLES.DEPARTMENT_OFFICER && user.departmentCode) {
      return [user.departmentCode as DepartmentCode];
    }
    return [] as DepartmentCode[];
  })();

  const documentTypes = new Set(documents.map((d) => d.type));
  const missingDocuments = REQUIRED_DOCUMENT_TYPES.filter((type) => !documentTypes.has(type));
  const cleared = approvalsByDepartment.filter((a) => a.status === "APPROVED").length;

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumb={
          <div className="flex items-center gap-2 text-xs text-cmd-dim">
            <Link to="/approvals" className="hover:text-brand">
              Approvals
            </Link>
            <span>/</span>
            <span className="code-id">{application.applicationCode}</span>
          </div>
        }
        title={pandal?.name ?? organisation?.name ?? "Application"}
        subtitle={`${organisation?.name ?? ""} · submitted ${formatDateTime(application.submittedAt)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ApplicationStatusBadge status={application.status} />
            <Badge tone={cleared === 5 ? "ok" : "neutral"}>{cleared}/5 cleared</Badge>
            {pandal ? (
              <>
                <PandalStatusBadge status={pandal.status ?? "DRAFT"} />
                <RiskBadge
                  score={pandal.currentRiskScore ?? 0}
                  level={pandal.currentRiskLevel ?? "LOW"}
                />
                <Link
                  to={`/pandals/${pandal.id}`}
                  className="rounded-card border border-cmd-border-strong px-3 py-1.5 text-xs font-medium text-cmd-text hover:bg-cmd-surface-2"
                >
                  Open Pandal 360
                </Link>
              </>
            ) : null}
          </div>
        }
      />

      {application.decisionRemarks ? (
        <Card className="border-brand/40 bg-brand-soft/10">
          <CardBody>
            <div className="label-caps text-brand">Decision</div>
            <p className="mt-1 text-sm text-cmd-text">{application.decisionRemarks}</p>
            <p className="mt-1 text-[11px] text-cmd-dim">
              {formatDateTime(application.decidedAt)}
            </p>
          </CardBody>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          {/* Applicant */}
          <Card>
            <CardHeader title="Organisation" subtitle="Step 1 of the application" />
            <CardBody>
              <DataList
                columns={2}
                items={[
                  { label: "Organisation", value: organisation?.name ?? "—" },
                  { label: "Type", value: organisation?.type?.replace(/_/g, " ") ?? "—" },
                  { label: "Registration No.", value: organisation?.registrationNumber ?? "—" },
                  { label: "Established", value: organisation?.establishedYear ?? "—" },
                  {
                    label: "President",
                    value: `${organisation?.presidentName ?? "—"} · ${organisation?.presidentPhone ?? "—"}`,
                  },
                  {
                    label: "Secretary",
                    value: organisation?.secretaryName
                      ? `${organisation.secretaryName} · ${organisation.secretaryPhone ?? ""}`
                      : "—",
                  },
                  { label: "Address", value: organisation?.address ?? "—" },
                  {
                    label: "Submitted By",
                    value: application.submittedBy
                      ? `${application.submittedBy.name} (${application.submittedBy.email})`
                      : "—",
                  },
                ]}
              />
            </CardBody>
          </Card>

          {/* Location */}
          {pandal?.location ? (
            <Card>
              <CardHeader title="Location" subtitle="Step 2 · geo-tagged by the organiser" />
              <CardBody>
                <DataList
                  columns={3}
                  items={[
                    { label: "Latitude", value: <span className="tabular">{pandal.location.latitude.toFixed(6)}</span> },
                    { label: "Longitude", value: <span className="tabular">{pandal.location.longitude.toFixed(6)}</span> },
                    { label: "Ward", value: pandal.location.ward },
                    { label: "Police Station", value: pandal.policeStation?.name ?? "—" },
                    { label: "Beat", value: pandal.location.beat ?? "—" },
                    { label: "Road Type", value: ROAD_TYPE_LABELS[pandal.location.roadType as RoadType] ?? pandal.location.roadType },
                    { label: "Access Width", value: pandal.location.accessWidthM ? `${pandal.location.accessWidthM} m` : "—" },
                    { label: "Sensitive Location", value: pandal.location.nearSensitiveLocation ? "Yes" : "No" },
                    { label: "Address", value: pandal.location.address },
                  ]}
                />
                {pandal.location.nearSensitiveLocation ? (
                  <p className="mt-3 rounded-card border border-status-warn/40 bg-status-warn-soft px-3 py-2 text-xs text-status-warn">
                    {pandal.location.sensitiveLocationNote}
                  </p>
                ) : null}
              </CardBody>
            </Card>
          ) : null}

          {/* Festival + safety */}
          {pandal ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Card>
                <CardHeader title="Festival Information" subtitle="Step 3" />
                <CardBody>
                  <DataList
                    columns={1}
                    items={[
                      { label: "Festival Dates", value: `${formatDate(pandal.festivalStartDate)} – ${formatDate(pandal.festivalEndDate)}` },
                      { label: "Expected Crowd", value: `${(pandal.expectedDailyFootfall ?? 0).toLocaleString("en-IN")} / day` },
                      { label: "Peak Hours", value: `${pandal.peakHoursStart} – ${pandal.peakHoursEnd}` },
                      { label: "Sound System", value: pandal.soundSystemUsed ? `${pandal.soundStartTime} – ${pandal.soundEndTime}` : "Not used" },
                      { label: "Volunteers", value: pandal.volunteerCount },
                      { label: "Pandal Size", value: pandal.pandalSizeSqm ? `${pandal.pandalSizeSqm} m²` : "—" },
                      { label: "Idol Height", value: pandal.idolHeightFt ? `${pandal.idolHeightFt} ft` : "—" },
                    ]}
                  />
                </CardBody>
              </Card>

              <Card>
                <CardHeader title="Safety Declaration" subtitle="Step 4" />
                <CardBody>
                  <DataList
                    columns={1}
                    items={[
                      { label: "Fire Extinguishers", value: pandal.fireExtinguishers },
                      { label: "Fire NOC", value: pandal.fireNocNumber ?? "Not provided" },
                      { label: "Electrical Load", value: pandal.electricalLoadKw ? `${pandal.electricalLoadKw} kW` : "—" },
                      { label: "Contractor", value: pandal.electricalContractor ?? "Not provided" },
                      { label: "Emergency Exits", value: pandal.emergencyExits },
                      { label: "CCTV", value: pandal.cctvCameras },
                      { label: "First Aid", value: pandal.firstAidAvailable ? "Yes" : "No" },
                      { label: "Toilets / Water", value: `${pandal.toiletsAvailable ? "Yes" : "No"} / ${pandal.drinkingWaterAvailable ? "Yes" : "No"}` },
                    ]}
                  />
                </CardBody>
              </Card>
            </div>
          ) : null}

          {/* Documents */}
          <Card>
            <CardHeader title="Documents" subtitle={`Step 5 · ${documents.length} uploaded`} />
            <CardBody>
              {missingDocuments.length ? (
                <div className="mb-3 rounded-card border border-status-warn/40 bg-status-warn-soft px-3 py-2">
                  <p className="text-xs font-semibold text-status-warn">
                    Missing required documents
                  </p>
                  <p className="mt-0.5 text-[11px] text-cmd-muted">
                    {missingDocuments.map((type) => DOCUMENT_TYPE_LABELS[type]).join(" · ")}
                  </p>
                </div>
              ) : null}

              {documents.length ? (
                <ul className="divide-y divide-cmd-border">
                  {documents.map((doc) => (
                    <li key={doc.id} className="flex items-center gap-3 py-2">
                      <FileText className="h-4 w-4 shrink-0 text-cmd-dim" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm text-cmd-text">
                          {DOCUMENT_TYPE_LABELS[doc.type as DocumentType] ?? doc.type}
                        </div>
                        <div className="truncate text-[11px] text-cmd-dim">
                          {doc.fileName} · {Math.round((doc.sizeBytes ?? 0) / 1024)} KB
                        </div>
                      </div>
                      <Badge tone={doc.verified ? "ok" : "idle"}>
                        {doc.verified ? "Verified" : "Unverified"}
                      </Badge>
                      <a
                        href={doc.filePath}
                        target="_blank"
                        rel="noreferrer"
                        className="shrink-0 text-xs font-medium text-brand hover:underline"
                      >
                        View
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title="No documents uploaded" />
              )}
            </CardBody>
          </Card>
        </div>

        {/* Decision + conversation, then the per-department detail */}
        <div className="space-y-4">
          {can(user, "ACTIVATE_PANDAL") ? (
            <Card className="border-brand/40">
              <CardHeader
                title="Decision"
                subtitle="Approve or deny this host request, or ask the host a question"
              />
              <CardBody>
                <HostDecision
                  applicationId={application.id}
                  status={application.status}
                  pendingDepartments={approvalsByDepartment
                    .filter((a) => a.status !== "APPROVED")
                    .map((a) => a.code)}
                  hostName={organisation?.presidentName ?? "the host"}
                  hostPhone={organisation?.presidentPhone ?? ""}
                  hostEmail={organisation?.email ?? null}
                  messages={messages.map((m) => ({
                    id: m.id,
                    senderName: m.senderName,
                    senderRole: m.senderRole,
                    body: m.body,
                    createdAt: m.createdAt,
                  }))}
                />
              </CardBody>
            </Card>
          ) : null}

          {approvalsByDepartment.map((approval) => {
            const code = approval.code as DepartmentCode;
            const canDecide =
              decidableDepartments.includes(code) && approval.status === "PENDING";

            return (
              <Card key={code}>
                <CardHeader
                  title={DEPARTMENT_LABELS[code]}
                  subtitle={
                    approval.officer
                      ? `${approval.officer}${approval.officerRank ? ` · ${approval.officerRank}` : ""}`
                      : "Awaiting decision"
                  }
                  action={<ApprovalStatusBadge status={approval.status} />}
                />
                <CardBody className="space-y-2">
                  {approval.remarks ? (
                    <p className="text-xs text-cmd-muted">{approval.remarks}</p>
                  ) : null}
                  {approval.conditions ? (
                    <p className="text-[11px] text-cmd-dim">
                      <span className="text-brand">Condition:</span> {approval.conditions}
                    </p>
                  ) : null}
                  {approval.decidedAt ? (
                    <p className="text-[11px] text-cmd-dim">
                      {formatDateTime(approval.decidedAt)}
                    </p>
                  ) : null}

                  {canDecide && approval.id ? (
                    <ApprovalDecision approvalId={approval.id} departmentCode={code} />
                  ) : approval.status === "PENDING" ? (
                    <p className="text-[11px] text-cmd-dim">
                      Awaiting the {DEPARTMENT_LABELS[code]} officer. You cannot decide on
                      their behalf.
                    </p>
                  ) : null}
                </CardBody>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
