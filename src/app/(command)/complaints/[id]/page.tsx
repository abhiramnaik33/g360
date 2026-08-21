import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin } from "lucide-react";
import { prisma } from "@/lib/db";
import { can, requireCapability } from "@/lib/auth/rbac";
import { ComplaintActions } from "@/components/command/complaint-actions";
import { EvidenceUploader } from "@/components/command/evidence-uploader";
import {
  ComplaintStatusBadge,
  PriorityBadge,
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
  ESCALATION_LADDER,
  RESOLUTION_CATEGORY_LABELS,
  ROLES,
  type ComplaintCategory,
} from "@/lib/constants/domain";
import { formatDateTime, formatMinutes, minutesBetween, relativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata(
  props: PageProps<"/complaints/[id]">,
): Promise<Metadata> {
  const { id } = await props.params;
  const complaint = await prisma.complaint.findUnique({
    where: { id },
    select: { complaintCode: true },
  });
  return { title: complaint?.complaintCode ?? "Complaint" };
}

export default async function ComplaintDetailPage(
  props: PageProps<"/complaints/[id]">,
) {
  const { id } = await props.params;
  const user = await requireCapability("VIEW_COMPLAINTS");

  const complaint = await prisma.complaint.findUnique({
    where: { id },
    include: {
      pandal: {
        include: {
          location: true,
          policeStation: { select: { id: true, name: true } },
        },
      },
      assignments: {
        include: {
          assignedTo: { select: { name: true, rank: true, beat: true } },
          assignedBy: { select: { name: true } },
        },
        orderBy: { assignedAt: "desc" },
      },
      evidence: { orderBy: { createdAt: "asc" } },
      actions: { orderBy: { createdAt: "asc" } },
      inspections: {
        select: { id: true, inspectionCode: true, overallResult: true, completedAt: true },
      },
    },
  });

  if (!complaint) notFound();

  // Officers who can be assigned: the owning station's field staff first.
  const officers = await prisma.user.findMany({
    where: {
      isActive: true,
      role: { in: [ROLES.BEAT_OFFICER, ROLES.POLICE_OFFICER, ROLES.TRAFFIC_OFFICER] },
      ...(complaint.pandal?.policeStation?.id
        ? {
            OR: [
              { policeStationId: complaint.pandal.policeStation.id },
              { role: ROLES.TRAFFIC_OFFICER },
            ],
          }
        : {}),
    },
    select: { id: true, name: true, rank: true, beat: true, role: true },
    orderBy: [{ role: "asc" }, { name: "asc" }],
  });

  const activeAssignment = complaint.assignments.find((a) => a.status === "ACTIVE");
  const responseMinutes = minutesBetween(
    complaint.reportedAt,
    complaint.firstResponseAt,
  );
  const resolutionMinutes = minutesBetween(
    complaint.reportedAt,
    complaint.resolvedAt,
  );
  const escalationRung = ESCALATION_LADDER[Math.max(0, complaint.escalationLevel - 1)];

  return (
    <div className="space-y-4">
      {/* Header */}
      <Card>
        <CardBody className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="mb-1 flex items-center gap-2 text-xs text-cmd-dim">
              <Link href="/complaints" className="hover:text-brand">
                Complaints
              </Link>
              <span>/</span>
              <span className="code-id">{complaint.complaintCode}</span>
            </div>

            <h1 className="text-xl font-semibold text-cmd-text">
              {COMPLAINT_CATEGORY_LABELS[complaint.category as ComplaintCategory] ??
                complaint.category}
            </h1>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <PriorityBadge priority={complaint.priority} />
              <ComplaintStatusBadge status={complaint.status} />
              <SlaBadge
                dueAt={complaint.slaDueAt}
                resolvedAt={complaint.resolvedAt}
                breached={complaint.slaBreached}
              />
              <Badge tone="neutral">Source: {complaint.source}</Badge>
              {complaint.escalationLevel > 1 ? (
                <Badge tone="crit" dot>
                  Escalated to {escalationRung.label}
                </Badge>
              ) : null}
            </div>

            <p className="mt-3 max-w-2xl text-sm text-cmd-text">
              {complaint.description}
            </p>

            <p className="mt-2 text-xs text-cmd-dim">
              Reported {formatDateTime(complaint.reportedAt)} (
              {relativeTime(complaint.reportedAt)}) ·{" "}
              {complaint.isAnonymous
                ? "Anonymous citizen"
                : `${complaint.citizenName ?? "Citizen"}${complaint.citizenPhone ? ` · ${complaint.citizenPhone}` : ""}`}
            </p>
          </div>

          {complaint.pandal ? (
            <div className="rounded-card border border-cmd-border bg-cmd-surface-2 p-3">
              <div className="label-caps">Linked Pandal</div>
              <Link
                href={`/pandals/${complaint.pandal.id}`}
                className="mt-1 block text-sm font-medium text-brand hover:underline"
              >
                {complaint.pandal.name}
              </Link>
              <div className="code-id mt-0.5 text-cmd-dim">
                {complaint.pandal.pandalCode}
              </div>
              <div className="mt-1 text-[11px] text-cmd-muted">
                Risk {complaint.pandal.currentRiskScore} ·{" "}
                {complaint.pandal.currentRiskLevel}
              </div>
              <div className="mt-0.5 text-[11px] text-cmd-dim">
                {complaint.pandal.policeStation?.name}
              </div>
            </div>
          ) : null}
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {/* Action log */}
          <Card>
            <CardHeader
              title="Response Log"
              subtitle="Every action taken on this complaint"
            />
            {complaint.actions.length ? (
              <ul className="divide-y divide-cmd-border">
                {complaint.actions.map((action) => (
                  <li key={action.id} className="px-4 py-2.5">
                    <div className="flex items-baseline gap-2">
                      <Badge tone="neutral">{action.actionType}</Badge>
                      <span className="text-[11px] text-cmd-dim">
                        {formatDateTime(action.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-cmd-text">{action.note}</p>
                    <p className="text-[11px] text-cmd-dim">{action.actorName}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No action recorded yet" />
            )}
          </Card>

          {/* Evidence */}
          <Card>
            <CardHeader
              title="Evidence"
              subtitle={`${complaint.evidence.length} file(s)`}
            />
            <CardBody className="space-y-3">
              {complaint.evidence.length ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {complaint.evidence.map((file) => (
                    <figure
                      key={file.id}
                      className="overflow-hidden rounded-card border border-cmd-border"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={file.filePath}
                        alt={file.caption ?? file.fileName}
                        className="h-32 w-full bg-cmd-surface-3 object-cover"
                      />
                      <figcaption className="px-2 py-1.5">
                        <div className="text-[11px] text-cmd-muted">
                          {file.source === "CITIZEN" ? "Citizen" : "Officer"}
                        </div>
                        <div className="truncate text-[10px] text-cmd-dim">
                          {formatDateTime(file.createdAt)}
                        </div>
                      </figcaption>
                    </figure>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-cmd-dim">
                  No evidence has been attached to this complaint.
                </p>
              )}

              {can(user, "RESPOND_COMPLAINT") ? (
                <EvidenceUploader complaintId={complaint.id} />
              ) : null}
            </CardBody>
          </Card>

          {/* Assignment history */}
          <Card>
            <CardHeader title="Assignment History" />
            {complaint.assignments.length ? (
              <ul className="divide-y divide-cmd-border">
                {complaint.assignments.map((assignment) => (
                  <li
                    key={assignment.id}
                    className="flex flex-wrap items-center gap-3 px-4 py-2.5"
                  >
                    <Badge
                      tone={assignment.status === "ACTIVE" ? "info" : "neutral"}
                    >
                      L{assignment.level} · {assignment.status}
                    </Badge>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm text-cmd-text">
                        {assignment.assignedTo.name}
                        {assignment.assignedTo.beat
                          ? ` · Beat ${assignment.assignedTo.beat}`
                          : ""}
                      </div>
                      {assignment.note ? (
                        <div className="text-[11px] text-cmd-muted">
                          {assignment.note}
                        </div>
                      ) : null}
                    </div>
                    <div className="text-right text-[11px] text-cmd-dim">
                      <div>{formatDateTime(assignment.assignedAt)}</div>
                      {assignment.assignedBy ? (
                        <div>by {assignment.assignedBy.name}</div>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="Not yet assigned" />
            )}
          </Card>
        </div>

        {/* Right column */}
        <div className="space-y-4">
          <Card>
            <CardHeader title="Actions" subtitle="Advance the complaint" />
            <CardBody>
              <ComplaintActions
                complaintId={complaint.id}
                status={complaint.status}
                officers={officers}
                canAssign={can(user, "ASSIGN_COMPLAINT")}
                canClose={can(user, "CLOSE_COMPLAINT")}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Timing & SLA" />
            <CardBody>
              <DataList
                columns={1}
                items={[
                  { label: "Reported", value: formatDateTime(complaint.reportedAt) },
                  { label: "SLA Target", value: `${complaint.slaMinutes} minutes` },
                  { label: "SLA Due", value: formatDateTime(complaint.slaDueAt) },
                  { label: "Acknowledged", value: formatDateTime(complaint.acknowledgedAt) },
                  { label: "Assigned", value: formatDateTime(complaint.assignedAt) },
                  {
                    label: "First Response",
                    value: complaint.firstResponseAt
                      ? `${formatDateTime(complaint.firstResponseAt)} (${formatMinutes(responseMinutes)})`
                      : "—",
                  },
                  {
                    label: "Resolved",
                    value: complaint.resolvedAt
                      ? `${formatDateTime(complaint.resolvedAt)} (${formatMinutes(resolutionMinutes)})`
                      : "—",
                  },
                  { label: "Closed", value: formatDateTime(complaint.closedAt) },
                  {
                    label: "Currently With",
                    value: activeAssignment?.assignedTo.name ?? "Unassigned",
                  },
                ]}
              />
            </CardBody>
          </Card>

          {complaint.latitude && complaint.longitude ? (
            <Card>
              <CardHeader title="Reported Location" />
              <CardBody className="space-y-2">
                <p className="tabular text-sm text-cmd-text">
                  {complaint.latitude.toFixed(6)}, {complaint.longitude.toFixed(6)}
                </p>
                {complaint.address ? (
                  <p className="text-xs text-cmd-muted">{complaint.address}</p>
                ) : null}
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${complaint.latitude},${complaint.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Navigate to spot
                </a>
              </CardBody>
            </Card>
          ) : null}

          {complaint.resolutionSummary ? (
            <Card>
              <CardHeader title="Resolution" />
              <CardBody>
                <Badge tone="ok">
                  {RESOLUTION_CATEGORY_LABELS[complaint.resolutionCategory ?? ""] ??
                    complaint.resolutionCategory}
                </Badge>
                <p className="mt-2 text-sm text-cmd-text">
                  {complaint.resolutionSummary}
                </p>
                <p className="mt-2 text-[11px] text-cmd-dim">
                  This text is shown to the citizen on their tracking page.
                </p>
              </CardBody>
            </Card>
          ) : null}

          {complaint.inspections.length ? (
            <Card>
              <CardHeader title="Linked Inspections" />
              <ul className="divide-y divide-cmd-border">
                {complaint.inspections.map((inspection) => (
                  <li key={inspection.id}>
                    <Link
                      href={`/inspections/${inspection.id}`}
                      className="flex items-center gap-2 px-4 py-2 text-xs hover:bg-cmd-surface-2"
                    >
                      <span className="code-id text-brand">
                        {inspection.inspectionCode}
                      </span>
                      <span className="text-cmd-muted">
                        {inspection.overallResult ?? "In progress"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
