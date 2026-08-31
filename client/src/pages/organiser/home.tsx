import { Link } from "react-router-dom";
import { FileText, Plus } from "lucide-react";
import { HostThread } from "@/components/forms/host-thread";
import {
  ApplicationStatusBadge,
  ComplaintStatusBadge,
  ImmersionStatusBadge,
  PandalStatusBadge,
  RiskBadge,
} from "@/components/command/status";
import { StatTile } from "@/components/command/kpi";
import { Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { PageError, PageLoading } from "@/components/page-state";
import { useApi, useTitle } from "@/lib/hooks";
import {
  COMPLAINT_CATEGORY_LABELS,
  DEPARTMENT_ORDER,
  type ComplaintCategory,
} from "@/lib/constants";
import { QrActions } from "@/components/qr-actions";
import { formatDate, relativeTime } from "@/lib/utils";
import type {
  Application,
  Complaint,
  DepartmentApproval,
  ImmersionPlan,
  OrganisationRef,
  Pandal,
} from "@/lib/types";

type OrganiserPandal = Pandal & {
  qrIdentity: { qrDataUrl: string; publicPath: string } | null;
  approvals: DepartmentApproval[];
  immersionPlan: ImmersionPlan | null;
  openComplaints: number;
  feedback: { total: number; average: number };
};

type OrganiserHome = {
  organisation: OrganisationRef | null;
  pandals?: OrganiserPandal[];
  applications?: Application[];
  notifications?: Array<{
    id: string;
    title: string;
    body: string;
    type: string;
    createdAt: string;
  }>;
  complaints?: Complaint[];
};

export default function OrganiserHomePage() {
  useTitle("Organiser Portal");
  const { data, loading, error, reload } = useApi<OrganiserHome>("/organiser/home");

  if (loading) return <PageLoading />;
  if (error || !data) {
    return <PageError message={error ?? "Portal unavailable"} onRetry={reload} />;
  }

  const { organisation } = data;
  if (!organisation) {
    return (
      <EmptyState
        title="No organisation linked to this account"
        message="Contact the command centre to register your organisation."
      />
    );
  }

  const pandals = data.pandals ?? [];
  const applications = data.applications ?? [];
  const notifications = data.notifications ?? [];
  const recentComplaints = data.complaints ?? [];
  const openComplaints = pandals.reduce((n, p) => n + p.openComplaints, 0);

  return (
    <div className="space-y-4">
      <PageHeader
        title={organisation.name}
        subtitle={`${organisation.type?.replace(/_/g, " ") ?? ""} · ${organisation.ward ?? ""}`}
        actions={
          <Link
            to="/organiser/application"
            className="flex items-center gap-1.5 rounded-card bg-brand px-3 py-1.5 text-xs font-semibold text-cmd-bg hover:bg-brand-strong"
          >
            <Plus className="h-3.5 w-3.5" />
            New Application
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="My Pandals" value={pandals.length} />
        <StatTile
          label="Approved"
          value={pandals.filter((p) => ["APPROVED", "ACTIVE"].includes(p.status)).length}
          tone="ok"
        />
        <StatTile
          label="Open Complaints"
          value={openComplaints}
          tone={openComplaints ? "crit" : "ok"}
        />
        <StatTile label="Applications" value={applications.length} />
      </div>

      {/* Pandals */}
      <Card>
        <CardHeader title="My Pandals" />
        {pandals.length ? (
          <ul className="divide-y divide-cmd-border">
            {pandals.map((pandal) => {
              const cleared = pandal.approvals.filter((a) => a.status === "APPROVED").length;
              return (
                <li key={pandal.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-cmd-text">
                          {pandal.name}
                        </span>
                        <PandalStatusBadge status={pandal.status} />
                        <RiskBadge
                          score={pandal.currentRiskScore}
                          level={pandal.currentRiskLevel}
                        />
                      </div>
                      <div className="code-id mt-0.5 text-cmd-dim">{pandal.pandalCode}</div>
                      {pandal.feedback.total > 0 ? (
                        <div className="mt-1 text-[11px] text-cmd-muted">
                          Visitor rating{" "}
                          <span className="font-semibold text-brand">
                            {pandal.feedback.average} / 5
                          </span>{" "}
                          from {pandal.feedback.total} review
                          {pandal.feedback.total === 1 ? "" : "s"}
                        </div>
                      ) : null}
                      <div className="mt-0.5 text-[11px] text-cmd-muted">
                        {pandal.location?.address}
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {DEPARTMENT_ORDER.map((code) => {
                          const approval = pandal.approvals.find(
                            (a) => a.department?.code === code,
                          );
                          const tone =
                            approval?.status === "APPROVED"
                              ? "ok"
                              : approval?.status === "REJECTED"
                                ? "crit"
                                : approval?.status === "CHANGES_REQUESTED"
                                  ? "warn"
                                  : "idle";
                          return (
                            <Badge key={code} tone={tone}>
                              {code}
                            </Badge>
                          );
                        })}
                        <Badge tone={cleared === 5 ? "ok" : "neutral"}>{cleared}/5 cleared</Badge>
                      </div>

                      {pandal.permissionValidTo ? (
                        <p className="mt-1.5 text-[11px] text-cmd-dim">
                          Permission valid {formatDate(pandal.permissionValidFrom)} –{" "}
                          {formatDate(pandal.permissionValidTo)}
                        </p>
                      ) : null}

                      {pandal.immersionPlan ? (
                        <div className="mt-1.5 flex items-center gap-2">
                          <ImmersionStatusBadge status={pandal.immersionPlan.status} />
                          <span className="text-[11px] text-cmd-dim">
                            {pandal.immersionPlan.slot
                              ? `${formatDate(pandal.immersionPlan.slot.date)} · ${pandal.immersionPlan.slot.startTime}–${pandal.immersionPlan.slot.endTime}`
                              : "Slot not yet allocated"}
                          </span>
                        </div>
                      ) : null}
                    </div>

                    {/* The organiser's own QR, ready to print and display */}
                    {pandal.qrIdentity ? (
                      <div className="shrink-0 text-center">
                        <img
                          src={pandal.qrIdentity.qrDataUrl}
                          alt={`QR code for ${pandal.pandalCode}`}
                          className="h-24 w-24 rounded bg-white p-1"
                        />
                        <a
                          href={pandal.qrIdentity.publicPath}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 block text-[10px] text-brand hover:underline"
                        >
                          Preview page
                        </a>
                        <QrActions
                          compact
                          qrDataUrl={pandal.qrIdentity.qrDataUrl}
                          pandalCode={pandal.pandalCode}
                          pandalName={pandal.name}
                        />
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            title="No pandal registered yet"
            message="Submit an application to register your pandal for this year."
            action={
              <Link
                to="/organiser/application"
                className="rounded-card bg-brand px-3 py-1.5 text-xs font-semibold text-cmd-bg"
              >
                Start Application
              </Link>
            }
          />
        )}
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Applications */}
        <Card>
          <CardHeader title="Applications" />
          {applications.length ? (
            <ul className="divide-y divide-cmd-border">
              {applications.map((application) => (
                <li
                  key={application.id}
                  className="flex flex-wrap items-center gap-2 px-4 py-2.5"
                >
                  <FileText className="h-4 w-4 shrink-0 text-cmd-dim" />
                  <span className="code-id text-cmd-muted">
                    {application.applicationCode}
                  </span>
                  <ApplicationStatusBadge status={application.status} />
                  <span className="ml-auto text-[11px] text-cmd-dim">
                    {application.submittedAt
                      ? `Submitted ${relativeTime(application.submittedAt)}`
                      : `Step ${application.currentStep} of 8`}
                  </span>
                  {application.decisionRemarks ? (
                    <p className="w-full text-[11px] text-cmd-muted">
                      {application.decisionRemarks}
                    </p>
                  ) : null}
                  <div className="w-full border-t border-cmd-border pt-2.5">
                    <HostThread
                      applicationId={application.id}
                      applicationCode={application.applicationCode}
                      messages={(application.messages ?? []).map((m) => ({
                        id: m.id,
                        senderName: m.senderName,
                        senderRole: m.senderRole,
                        body: m.body,
                        createdAt: m.createdAt,
                      }))}
                    />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No application submitted yet" />
          )}
        </Card>

        {/* Notifications */}
        <Card>
          <CardHeader title="Updates" subtitle="Decisions and alerts for you" />
          {notifications.length ? (
            <ul className="divide-y divide-cmd-border">
              {notifications.map((notification) => (
                <li key={notification.id} className="px-4 py-2.5">
                  <div className="flex items-baseline gap-2">
                    <Badge
                      tone={
                        notification.type === "CRITICAL"
                          ? "crit"
                          : notification.type === "WARNING"
                            ? "warn"
                            : "info"
                      }
                    >
                      {notification.type}
                    </Badge>
                    <span className="text-[11px] text-cmd-dim">
                      {relativeTime(notification.createdAt)}
                    </span>
                  </div>
                  <div className="mt-1 text-sm text-cmd-text">{notification.title}</div>
                  <p className="text-xs text-cmd-muted">{notification.body}</p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No updates yet" />
          )}
        </Card>
      </div>

      {/* Complaints against my pandals */}
      <Card>
        <CardHeader
          title="Complaints About My Pandals"
          subtitle="What citizens reported and what the police did about it"
        />
        {recentComplaints.length ? (
          <ul className="divide-y divide-cmd-border">
            {recentComplaints.map((complaint) => (
              <li key={complaint.id} className="px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="code-id text-cmd-dim">{complaint.complaintCode}</span>
                  <ComplaintStatusBadge status={complaint.status} />
                  <span className="ml-auto text-[11px] text-cmd-dim">
                    {relativeTime(complaint.reportedAt)}
                  </span>
                </div>
                <div className="mt-1 text-sm text-cmd-text">
                  {COMPLAINT_CATEGORY_LABELS[complaint.category as ComplaintCategory] ??
                    complaint.category}
                  <span className="text-cmd-dim"> · {complaint.pandal?.name}</span>
                </div>
                {complaint.resolutionSummary ? (
                  <p className="mt-0.5 text-[11px] text-cmd-muted">
                    Action taken: {complaint.resolutionSummary}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No complaints have been reported" />
        )}
      </Card>
    </div>
  );
}
