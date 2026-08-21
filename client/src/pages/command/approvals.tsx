import { Link, useSearchParams } from "react-router-dom";
import { ApplicationStatusBadge, ApprovalStatusBadge } from "@/components/command/status";
import { StatTile } from "@/components/command/kpi";
import { Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { PageError, PageLoading } from "@/components/page-state";
import { useApi, useTitle } from "@/lib/hooks";
import { query as toQuery } from "@/lib/api";
import {
  APPROVAL_STATUS,
  DEPARTMENT_LABELS,
  DEPARTMENT_ORDER,
  type DepartmentCode,
} from "@/lib/constants";
import { formatDateTime, relativeTime } from "@/lib/utils";
import type { Application, DepartmentApproval } from "@/lib/types";

type ApprovalsBoard = {
  approvals: DepartmentApproval[];
  department: string;
  status: string;
  byStatus: Array<{ status: string; count: number }>;
  byDepartment: Array<{ code: string; name: string; pending: number }>;
  applications: Application[];
};

export default function ApprovalsPage() {
  useTitle("Approvals");
  const [params] = useSearchParams();

  const department = params.get("department") ?? undefined;
  const status = params.get("status") ?? undefined;

  const { data, loading, error, reload } = useApi<ApprovalsBoard>(
    `/applications/approvals${toQuery({ department, status })}`,
  );

  if (loading) return <PageLoading />;
  if (error || !data) {
    return <PageError message={error ?? "Approvals unavailable"} onRetry={reload} />;
  }

  const { approvals, applications, byStatus, byDepartment } = data;
  // The API resolves the officer's default queue when the URL says nothing.
  const activeDepartment = data.department;
  const activeStatus = data.status;

  const pendingFor = (code: string) =>
    byDepartment.find((d) => d.code === code)?.pending ?? 0;
  const countFor = (key: string) => byStatus.find((s) => s.status === key)?.count ?? 0;

  const href = (patch: Record<string, string>) => {
    const next = new URLSearchParams({
      department: activeDepartment,
      status: activeStatus,
      ...patch,
    });
    return `/approvals?${next}`;
  };

  const now = Date.now();

  return (
    <div className="space-y-4">
      <PageHeader
        title="Host Requests"
        subtitle="Every request to host a pandal, in one place — open one to approve, deny or message the host"
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Pending" value={countFor("PENDING")} tone="warn" />
        <StatTile label="Approved" value={countFor("APPROVED")} tone="ok" />
        <StatTile label="Changes Requested" value={countFor("CHANGES_REQUESTED")} tone="warn" />
        <StatTile label="Rejected" value={countFor("REJECTED")} tone="crit" />
      </div>

      {/* Applications awaiting a full decision */}
      <Card>
        <CardHeader
          title="Awaiting Your Decision"
          subtitle={`${applications.length} host request(s) awaiting a final decision`}
        />
        {applications.length ? (
          <ul className="divide-y divide-cmd-border">
            {applications.map((application) => {
              const cleared = (application.approvals ?? []).filter(
                (a) => a.status === APPROVAL_STATUS.APPROVED,
              ).length;
              return (
                <li key={application.id}>
                  <Link
                    to={`/pandals/applications/${application.id}`}
                    className="block px-4 py-3 hover:bg-cmd-surface-2"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="code-id text-brand">{application.applicationCode}</span>
                      <ApplicationStatusBadge status={application.status} />
                      <Badge tone={cleared === 5 ? "ok" : "neutral"}>
                        {cleared}/5 departments cleared
                      </Badge>
                      <span className="ml-auto text-[11px] text-cmd-dim">
                        Submitted {relativeTime(application.submittedAt)}
                      </span>
                    </div>
                    <div className="mt-1 text-sm font-medium text-cmd-text">
                      {application.pandal?.name ?? "Pandal not yet created"}
                    </div>
                    <div className="text-[11px] text-cmd-dim">
                      {application.organisation?.name} ·{" "}
                      {application.pandal?.location?.ward ?? "—"} ·{" "}
                      {application.pandal?.policeStation?.name ?? "—"}
                    </div>

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {DEPARTMENT_ORDER.map((code) => {
                        const found = (application.approvals ?? []).find(
                          (a) => a.department?.code === code,
                        );
                        const tone =
                          found?.status === "APPROVED"
                            ? "ok"
                            : found?.status === "REJECTED"
                              ? "crit"
                              : found?.status === "CHANGES_REQUESTED"
                                ? "warn"
                                : "idle";
                        return (
                          <Badge key={code} tone={tone}>
                            {code}
                          </Badge>
                        );
                      })}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            title="No host request is awaiting review"
            message="Every submitted request has reached a decision."
          />
        )}
      </Card>

      {/* Department queue */}
      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="label-caps mr-1">Department</span>
            <Link
              to={href({ department: "ALL" })}
              className={chipClass(activeDepartment === "ALL")}
            >
              All
            </Link>
            {DEPARTMENT_ORDER.map((code) => (
              <Link
                key={code}
                to={href({ department: code })}
                className={chipClass(activeDepartment === code)}
              >
                {DEPARTMENT_LABELS[code as DepartmentCode]}
                {pendingFor(code) ? (
                  <span className="ml-1 rounded bg-status-warn px-1 text-[9px] font-bold text-cmd-bg">
                    {pendingFor(code)}
                  </span>
                ) : null}
              </Link>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="label-caps mr-1">Status</span>
            {["PENDING", "APPROVED", "CHANGES_REQUESTED", "REJECTED", "ALL"].map((value) => (
              <Link
                key={value}
                to={href({ status: value })}
                className={chipClass(activeStatus === value)}
              >
                {value.replace("_", " ")}
              </Link>
            ))}
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Departmental Clearances"
          subtitle={`${approvals.length} record(s) — the detailed per-department view`}
        />
        {approvals.length ? (
          <ul className="divide-y divide-cmd-border">
            {approvals.map((approval) => {
              const application = approval.application as Application | null;
              const overdue =
                approval.status === "PENDING" &&
                approval.slaDueAt &&
                new Date(approval.slaDueAt).getTime() < now;
              return (
                <li key={approval.id}>
                  <Link
                    to={`/pandals/applications/${application?.id}`}
                    className="block px-4 py-2.5 hover:bg-cmd-surface-2"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="brand">{approval.department?.code}</Badge>
                      <ApprovalStatusBadge status={approval.status} />
                      <span className="code-id text-cmd-dim">
                        {application?.applicationCode}
                      </span>
                      {overdue ? (
                        <Badge tone="crit" dot>
                          Decision overdue
                        </Badge>
                      ) : null}
                      <span className="ml-auto text-[11px] text-cmd-dim">
                        {approval.decidedAt
                          ? `Decided ${formatDateTime(approval.decidedAt)}`
                          : `Due ${formatDateTime(approval.slaDueAt)}`}
                      </span>
                    </div>
                    <div className="mt-1 text-sm text-cmd-text">
                      {approval.pandal?.name ?? application?.organisation?.name}
                    </div>
                    <div className="text-[11px] text-cmd-dim">
                      {approval.pandal?.location?.ward ?? "—"} ·{" "}
                      {approval.pandal?.policeStation?.name ?? "—"}
                      {approval.officer ? ` · decided by ${approval.officer.name}` : ""}
                    </div>
                    {approval.remarks ? (
                      <div className="mt-1 text-xs text-cmd-muted">{approval.remarks}</div>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState title="Nothing in this queue" />
        )}
      </Card>
    </div>
  );
}

function chipClass(active: boolean) {
  return `rounded border px-2 py-0.5 text-[11px] transition-colors ${
    active
      ? "border-brand bg-brand-soft/40 text-brand"
      : "border-cmd-border text-cmd-muted hover:border-cmd-border-strong hover:text-cmd-text"
  }`;
}
