import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireCapability } from "@/lib/auth/rbac";
import {
  Card,
  EmptyState,
  Input,
  PageHeader,
  Select,
  Table,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import { StatTile } from "@/components/command/kpi";
import {
  AUDIT_ACTION_LABELS,
  DEPARTMENT_ORDER,
} from "@/lib/constants/domain";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Audit Log" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 60;

export default async function AuditLogPage(props: PageProps<"/audit-logs">) {
  await requireCapability("VIEW_AUDIT_LOG");
  const search = await props.searchParams;

  const action = typeof search.action === "string" ? search.action : "ALL";
  const actorId = typeof search.actor === "string" ? search.actor : "ALL";
  const department = typeof search.department === "string" ? search.department : "ALL";
  const pandalId = typeof search.pandal === "string" ? search.pandal : "ALL";
  const from = typeof search.from === "string" ? search.from : "";
  const to = typeof search.to === "string" ? search.to : "";
  const page = Math.max(1, Number(search.page ?? 1) || 1);

  const where = {
    ...(action !== "ALL" ? { action } : {}),
    ...(actorId !== "ALL" ? { actorUserId: actorId } : {}),
    ...(department !== "ALL" ? { departmentCode: department } : {}),
    ...(pandalId !== "ALL" ? { pandalId } : {}),
    ...(from || to
      ? {
          createdAt: {
            ...(from ? { gte: new Date(from) } : {}),
            ...(to ? { lte: new Date(`${to}T23:59:59`) } : {}),
          },
        }
      : {}),
  };

  const [logs, total, actors, pandals, actionGroups] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: {
        actor: { select: { name: true, rank: true } },
        pandal: { select: { id: true, name: true, pandalCode: true } },
      },
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    prisma.auditLog.count({ where }),
    prisma.user.findMany({
      where: { auditLogs: { some: {} } },
      select: { id: true, name: true, role: true },
      orderBy: { name: "asc" },
    }),
    prisma.pandal.findMany({
      select: { id: true, name: true, pandalCode: true },
      orderBy: { pandalCode: "asc" },
    }),
    prisma.auditLog.groupBy({ by: ["action"], _count: true }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const distinctActions = actionGroups
    .map((g) => g.action)
    .sort((a, b) => a.localeCompare(b));

  const pageHref = (next: number) => {
    const params = new URLSearchParams();
    if (action !== "ALL") params.set("action", action);
    if (actorId !== "ALL") params.set("actor", actorId);
    if (department !== "ALL") params.set("department", department);
    if (pandalId !== "ALL") params.set("pandal", pandalId);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    params.set("page", String(next));
    return `/audit-logs?${params}`;
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Audit Log"
        subtitle="Immutable record of every significant action in the system"
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Matching Entries" value={total.toLocaleString("en-IN")} />
        <StatTile label="Distinct Actions" value={distinctActions.length} />
        <StatTile label="Users With Activity" value={actors.length} />
        <StatTile label="Page" value={`${page} / ${totalPages}`} />
      </div>

      {/* Filters */}
      <Card className="p-3">
        <form action="/audit-logs" className="grid grid-cols-1 gap-3 md:grid-cols-6">
          <label className="block">
            <span className="label-caps mb-1 block">Action</span>
            <Select name="action" defaultValue={action}>
              <option value="ALL">All actions</option>
              {distinctActions.map((value) => (
                <option key={value} value={value}>
                  {AUDIT_ACTION_LABELS[value] ?? value}
                </option>
              ))}
            </Select>
          </label>

          <label className="block">
            <span className="label-caps mb-1 block">User</span>
            <Select name="actor" defaultValue={actorId}>
              <option value="ALL">All users</option>
              {actors.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </Select>
          </label>

          <label className="block">
            <span className="label-caps mb-1 block">Department</span>
            <Select name="department" defaultValue={department}>
              <option value="ALL">All departments</option>
              {DEPARTMENT_ORDER.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </Select>
          </label>

          <label className="block">
            <span className="label-caps mb-1 block">Pandal</span>
            <Select name="pandal" defaultValue={pandalId}>
              <option value="ALL">All pandals</option>
              {pandals.map((pandal) => (
                <option key={pandal.id} value={pandal.id}>
                  {pandal.pandalCode} — {pandal.name.slice(0, 30)}
                </option>
              ))}
            </Select>
          </label>

          <label className="block">
            <span className="label-caps mb-1 block">From</span>
            <Input type="date" name="from" defaultValue={from} />
          </label>

          <label className="block">
            <span className="label-caps mb-1 block">To</span>
            <div className="flex gap-2">
              <Input type="date" name="to" defaultValue={to} />
              <button
                type="submit"
                className="shrink-0 rounded-card bg-brand px-3 text-xs font-semibold text-cmd-bg hover:bg-brand-strong"
              >
                Filter
              </button>
            </div>
          </label>
        </form>
      </Card>

      <Card>
        {logs.length ? (
          <Table>
            <thead>
              <tr>
                <Th className="whitespace-nowrap">Timestamp</Th>
                <Th>Action</Th>
                <Th>Summary</Th>
                <Th>Pandal</Th>
                <Th>Actor</Th>
                <Th>Dept</Th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <Tr key={log.id}>
                  <Td className="whitespace-nowrap text-[11px] text-cmd-dim">
                    {formatDateTime(log.createdAt)}
                  </Td>
                  <Td className="whitespace-nowrap text-xs text-cmd-text">
                    {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                  </Td>
                  <Td className="max-w-96 text-xs text-cmd-muted">
                    {log.summary}
                  </Td>
                  <Td className="max-w-40">
                    {log.pandal ? (
                      <Link
                        href={`/pandals/${log.pandal.id}`}
                        className="code-id truncate text-brand hover:underline"
                      >
                        {log.pandal.pandalCode}
                      </Link>
                    ) : (
                      <span className="text-cmd-dim">—</span>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap text-xs text-cmd-muted">
                    {log.actorName}
                  </Td>
                  <Td className="text-[11px] text-cmd-dim">
                    {log.departmentCode ?? "—"}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState title="No audit entries match these filters" />
        )}
      </Card>

      {totalPages > 1 ? (
        <div className="flex items-center justify-between">
          <Link
            href={pageHref(Math.max(1, page - 1))}
            className={`rounded-card border border-cmd-border px-3 py-1.5 text-xs ${
              page === 1 ? "pointer-events-none opacity-40" : "hover:bg-cmd-surface-2"
            }`}
          >
            ← Previous
          </Link>
          <span className="text-xs text-cmd-dim">
            Page {page} of {totalPages}
          </span>
          <Link
            href={pageHref(Math.min(totalPages, page + 1))}
            className={`rounded-card border border-cmd-border px-3 py-1.5 text-xs ${
              page === totalPages ? "pointer-events-none opacity-40" : "hover:bg-cmd-surface-2"
            }`}
          >
            Next →
          </Link>
        </div>
      ) : null}
    </div>
  );
}
