import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireCapability } from "@/lib/auth/rbac";
import {
  ApplicationStatusBadge,
  ApprovalStatusBadge,
} from "@/components/command/status";
import { StatTile } from "@/components/command/kpi";
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
} from "@/components/ui";
import {
  APPROVAL_STATUS,
  DEPARTMENT_LABELS,
  DEPARTMENT_ORDER,
  ROLES,
  type DepartmentCode,
} from "@/lib/constants/domain";
import { formatDateTime, relativeTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Approvals" };
export const dynamic = "force-dynamic";

export default async function ApprovalsPage(props: PageProps<"/approvals">) {
  const user = await requireCapability("REVIEW_APPLICATION");
  const search = await props.searchParams;

  // A department officer defaults to their own queue; command roles see all.
  const defaultDepartment =
    user.role === ROLES.DEPARTMENT_OFFICER
      ? (user.departmentCode ?? "ALL")
      : user.role === ROLES.TRAFFIC_OFFICER
        ? "TRAFFIC"
        : "ALL";
  const department =
    typeof search.department === "string" ? search.department : defaultDepartment;
  const status = typeof search.status === "string" ? search.status : "PENDING";

  const where = {
    ...(department !== "ALL" ? { department: { code: department } } : {}),
    ...(status !== "ALL" ? { status } : {}),
  };

  const [approvals, byStatus, byDepartment, applications] = await Promise.all([
    prisma.departmentApproval.findMany({
      where,
      include: {
        department: true,
        officer: { select: { name: true } },
        application: {
          include: { organisation: { select: { name: true } } },
        },
        pandal: {
          include: {
            location: { select: { ward: true, address: true } },
            policeStation: { select: { name: true } },
          },
        },
      },
      orderBy: [{ slaDueAt: "asc" }],
      take: 200,
    }),
    prisma.departmentApproval.groupBy({ by: ["status"], _count: true }),
    prisma.departmentApproval.groupBy({
      by: ["departmentId"],
      where: { status: "PENDING" },
      _count: true,
    }),
    prisma.application.findMany({
      where: { status: { in: ["SUBMITTED", "UNDER_REVIEW", "CHANGES_REQUESTED"] } },
      include: {
        organisation: { select: { name: true } },
        pandal: {
          select: {
            id: true,
            name: true,
            pandalCode: true,
            location: { select: { ward: true } },
            policeStation: { select: { name: true } },
          },
        },
        approvals: { include: { department: { select: { code: true } } } },
      },
      orderBy: { submittedAt: "asc" },
    }),
  ]);

  const departments = await prisma.department.findMany();
  const pendingFor = (code: string) => {
    const dept = departments.find((d) => d.code === code);
    return byDepartment.find((b) => b.departmentId === dept?.id)?._count ?? 0;
  };

  const countFor = (key: string) =>
    byStatus.find((s) => s.status === key)?._count ?? 0;

  const href = (patch: Record<string, string>) => {
    const params = new URLSearchParams({ department, status, ...patch });
    return `/approvals?${params}`;
  };

  // Server component: reading the clock here is a data concern, not render
  // impurity — this value is computed once per request to flag overdue rows.
  // eslint-disable-next-line react-hooks/purity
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
              const cleared = application.approvals.filter(
                (a) => a.status === APPROVAL_STATUS.APPROVED,
              ).length;
              return (
                <li key={application.id}>
                  <Link
                    href={`/pandals/applications/${application.id}`}
                    className="block px-4 py-3 hover:bg-cmd-surface-2"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="code-id text-brand">
                        {application.applicationCode}
                      </span>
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
                      {application.organisation.name} ·{" "}
                      {application.pandal?.location?.ward ?? "—"} ·{" "}
                      {application.pandal?.policeStation?.name ?? "—"}
                    </div>

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {DEPARTMENT_ORDER.map((code) => {
                        const found = application.approvals.find(
                          (a) => a.department.code === code,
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
              href={href({ department: "ALL" })}
              className={chipClass(department === "ALL")}
            >
              All
            </Link>
            {DEPARTMENT_ORDER.map((code) => (
              <Link
                key={code}
                href={href({ department: code })}
                className={chipClass(department === code)}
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
            {["PENDING", "APPROVED", "CHANGES_REQUESTED", "REJECTED", "ALL"].map(
              (value) => (
                <Link
                  key={value}
                  href={href({ status: value })}
                  className={chipClass(status === value)}
                >
                  {value.replace("_", " ")}
                </Link>
              ),
            )}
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
              const overdue =
                approval.status === "PENDING" &&
                approval.slaDueAt &&
                approval.slaDueAt.getTime() < now;
              return (
                <li key={approval.id}>
                  <Link
                    href={`/pandals/applications/${approval.applicationId}`}
                    className="block px-4 py-2.5 hover:bg-cmd-surface-2"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="brand">{approval.department.code}</Badge>
                      <ApprovalStatusBadge status={approval.status} />
                      <span className="code-id text-cmd-dim">
                        {approval.application.applicationCode}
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
                      {approval.pandal?.name ?? approval.application.organisation.name}
                    </div>
                    <div className="text-[11px] text-cmd-dim">
                      {approval.pandal?.location?.ward ?? "—"} ·{" "}
                      {approval.pandal?.policeStation?.name ?? "—"}
                      {approval.officer ? ` · decided by ${approval.officer.name}` : ""}
                    </div>
                    {approval.remarks ? (
                      <div className="mt-1 text-xs text-cmd-muted">
                        {approval.remarks}
                      </div>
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
