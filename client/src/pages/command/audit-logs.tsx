import { Link, useSearchParams } from "react-router-dom";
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
import { PageError, PageLoading } from "@/components/page-state";
import { useApi, useTitle } from "@/lib/hooks";
import { query as toQuery } from "@/lib/api";
import { AUDIT_ACTION_LABELS, DEPARTMENT_ORDER } from "@/lib/constants";
import { formatDateTime } from "@/lib/utils";
import type { AuditLog } from "@/lib/types";

type AuditPage = {
  logs: AuditLog[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  actors: Array<{ id: string; name: string; role: string }>;
  pandals: Array<{ id: string; name: string; pandalCode: string }>;
  actions: Array<{ action: string; count: number }>;
};

export default function AuditLogPage() {
  useTitle("Audit Log");
  const [params, setParams] = useSearchParams();

  const action = params.get("action") ?? "ALL";
  const actorId = params.get("actor") ?? "ALL";
  const department = params.get("department") ?? "ALL";
  const pandalId = params.get("pandal") ?? "ALL";
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const page = Math.max(1, Number(params.get("page") ?? 1) || 1);

  const { data, loading, error, reload } = useApi<AuditPage>(
    `/admin/audit-logs${toQuery({ action, actor: actorId, department, pandal: pandalId, from, to, page })}`,
  );

  /** Filters submit as one form; the URL stays the source of truth. */
  function applyFilters(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next = new URLSearchParams();
    for (const key of ["action", "actor", "department", "pandal", "from", "to"]) {
      const value = String(form.get(key) ?? "");
      if (value && value !== "ALL") next.set(key, value);
    }
    setParams(next);
  }

  const pageHref = (nextPage: number) => {
    const next = new URLSearchParams(params);
    next.set("page", String(nextPage));
    return `/audit-logs?${next}`;
  };

  if (loading) return <PageLoading />;
  if (error || !data) {
    return <PageError message={error ?? "Audit log unavailable"} onRetry={reload} />;
  }

  const { logs, total, totalPages, actors, pandals, actions } = data;
  const distinctActions = actions.map((a) => a.action).sort((a, b) => a.localeCompare(b));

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
        <form onSubmit={applyFilters} className="grid grid-cols-1 gap-3 md:grid-cols-6">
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
                  <Td className="max-w-96 text-xs text-cmd-muted">{log.summary}</Td>
                  <Td className="max-w-40">
                    {log.pandal ? (
                      <Link
                        to={`/pandals/${log.pandal.id}`}
                        className="code-id truncate text-brand hover:underline"
                      >
                        {log.pandal.pandalCode}
                      </Link>
                    ) : (
                      <span className="text-cmd-dim">—</span>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap text-xs text-cmd-muted">{log.actorName}</Td>
                  <Td className="text-[11px] text-cmd-dim">{log.departmentCode ?? "—"}</Td>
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
            to={pageHref(Math.max(1, page - 1))}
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
            to={pageHref(Math.min(totalPages, page + 1))}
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
