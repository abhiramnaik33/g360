import { Link, useSearchParams } from "react-router-dom";
import { ComplaintStatusBadge, PriorityBadge, SlaBadge } from "@/components/command/status";
import { SlaSweepButton } from "@/components/command/sla-sweep";
import { StatTile } from "@/components/command/kpi";
import { Card, EmptyState, PageHeader, Table, Td, Th, Tr } from "@/components/ui";
import { PageError, PageLoading } from "@/components/page-state";
import { useApi, useTitle } from "@/lib/hooks";
import { query as toQuery } from "@/lib/api";
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_CATEGORY_LABELS,
  COMPLAINT_STATUS,
  COMPLAINT_STATUS_LABELS,
  OPEN_COMPLAINT_STATUSES,
  PRIORITIES,
  type ComplaintCategory,
} from "@/lib/constants";
import { formatMinutes, minutesBetween, relativeTime } from "@/lib/utils";
import type { QueuedComplaint } from "@/lib/types";

type ComplaintsBoard = {
  complaints: QueuedComplaint[];
  statusCounts: Array<{ status: string; count: number }>;
  overdueCount: number;
  resolvedSample: Array<{ reportedAt: string; resolvedAt: string; slaDueAt: string }>;
};

export default function ComplaintsPage() {
  useTitle("Complaints");
  const [params] = useSearchParams();

  const status = params.get("status") ?? "ALL";
  const priority = params.get("priority") ?? "ALL";
  const category = params.get("category") ?? "ALL";
  const overdueOnly = params.get("overdue") === "1";
  const pandalId = params.get("pandal") ?? undefined;

  const { data, loading, error, reload } = useApi<ComplaintsBoard>(
    `/complaints${toQuery({
      status,
      priority,
      category,
      overdue: overdueOnly ? "1" : undefined,
      pandal: pandalId,
    })}`,
  );

  const filterHref = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    const merged: Record<string, string | undefined> = {
      status,
      priority,
      category,
      ...patch,
    };
    for (const [key, value] of Object.entries(merged)) {
      if (value && value !== "ALL") next.set(key, value);
    }
    if (overdueOnly && patch.overdue === undefined) next.set("overdue", "1");
    if (patch.overdue === "1") next.set("overdue", "1");
    if (pandalId) next.set("pandal", pandalId);
    return `/complaints${next.toString() ? `?${next}` : ""}`;
  };

  if (loading) return <PageLoading label="Loading the complaint queue…" />;
  if (error || !data) {
    return <PageError message={error ?? "Complaints unavailable"} onRetry={reload} />;
  }

  const { complaints, statusCounts, overdueCount, resolvedSample } = data;

  const countFor = (key: string) => statusCounts.find((c) => c.status === key)?.count ?? 0;
  const open = OPEN_COMPLAINT_STATUSES.reduce((n, s) => n + countFor(s), 0);
  const total = statusCounts.reduce((n, c) => n + c.count, 0);

  const durations = resolvedSample
    .map((c) => minutesBetween(c.reportedAt, c.resolvedAt))
    .filter((v): v is number => v != null);
  const avg = durations.length
    ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
    : null;
  const withinSla = resolvedSample.filter(
    (c) => c.resolvedAt && new Date(c.resolvedAt) <= new Date(c.slaDueAt),
  ).length;
  const slaCompliance = resolvedSample.length
    ? Math.round((withinSla / resolvedSample.length) * 100)
    : 0;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Complaints"
        subtitle="Citizen reports, assignment and SLA tracking"
        actions={<SlaSweepButton />}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatTile label="Total" value={total} href="/complaints" />
        <StatTile
          label="Open"
          value={open}
          tone={open ? "warn" : "ok"}
          href="/complaints?status=OPEN"
        />
        <StatTile
          label="Overdue"
          value={overdueCount}
          tone={overdueCount ? "crit" : "ok"}
          href="/complaints?overdue=1"
        />
        <StatTile label="Avg Response" value={formatMinutes(avg)} />
        <StatTile
          label="SLA Compliance"
          value={`${slaCompliance}%`}
          tone={slaCompliance >= 80 ? "ok" : slaCompliance >= 60 ? "warn" : "crit"}
          hint={`${withinSla}/${resolvedSample.length} resolved within target`}
        />
      </div>

      {/* Filters */}
      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <FilterRow
            label="Status"
            active={overdueOnly ? "OVERDUE" : status}
            options={[
              { value: "ALL", label: "All", href: filterHref({ status: "ALL", overdue: undefined }) },
              { value: "OPEN", label: "Open", href: filterHref({ status: "OPEN", overdue: undefined }) },
              { value: "OVERDUE", label: "Overdue", href: filterHref({ status: "ALL", overdue: "1" }) },
              ...Object.values(COMPLAINT_STATUS).map((s) => ({
                value: s,
                label: COMPLAINT_STATUS_LABELS[s],
                href: filterHref({ status: s, overdue: undefined }),
              })),
            ]}
          />
          <FilterRow
            label="Priority"
            active={priority}
            options={[
              { value: "ALL", label: "All", href: filterHref({ priority: "ALL" }) },
              ...Object.values(PRIORITIES).map((p) => ({
                value: p,
                label: p,
                href: filterHref({ priority: p }),
              })),
            ]}
          />
          <FilterRow
            label="Category"
            active={category}
            options={[
              { value: "ALL", label: "All", href: filterHref({ category: "ALL" }) },
              ...Object.values(COMPLAINT_CATEGORIES).map((c) => ({
                value: c,
                label: COMPLAINT_CATEGORY_LABELS[c],
                href: filterHref({ category: c }),
              })),
            ]}
          />
        </div>
      </Card>

      <Card>
        {complaints.length ? (
          <Table>
            <thead>
              <tr>
                <Th>Complaint</Th>
                <Th>Category</Th>
                <Th>Pandal</Th>
                <Th>Priority</Th>
                <Th>Status</Th>
                <Th>SLA</Th>
                <Th>Assigned To</Th>
                <Th>Reported</Th>
              </tr>
            </thead>
            <tbody>
              {complaints.map((complaint) => (
                <Tr key={complaint.id}>
                  <Td>
                    <Link
                      to={`/complaints/${complaint.id}`}
                      className="code-id text-brand hover:underline"
                    >
                      {complaint.complaintCode}
                    </Link>
                  </Td>
                  <Td className="max-w-72">
                    <div className="text-cmd-text">
                      {COMPLAINT_CATEGORY_LABELS[complaint.category as ComplaintCategory] ??
                        complaint.category}
                    </div>
                    <div className="truncate text-[11px] text-cmd-dim">
                      {complaint.description}
                    </div>
                  </Td>
                  <Td className="max-w-48">
                    {complaint.pandal ? (
                      <Link
                        to={`/pandals/${complaint.pandal.id}`}
                        className="truncate text-cmd-muted hover:text-brand"
                      >
                        {complaint.pandal.name}
                      </Link>
                    ) : (
                      <span className="text-cmd-dim">—</span>
                    )}
                  </Td>
                  <Td>
                    <PriorityBadge priority={complaint.priority} />
                  </Td>
                  <Td>
                    <ComplaintStatusBadge status={complaint.status} />
                  </Td>
                  <Td>
                    <SlaBadge
                      dueAt={complaint.slaDueAt}
                      resolvedAt={complaint.resolvedAt}
                      breached={complaint.slaBreached}
                    />
                  </Td>
                  <Td className="text-cmd-muted">
                    {complaint.activeAssignment?.assignedToName ?? (
                      <span className="text-status-warn">Unassigned</span>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap text-[11px] text-cmd-dim">
                    {relativeTime(complaint.reportedAt)}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState
            title="No complaints match these filters"
            message="Try clearing the filters above."
          />
        )}
      </Card>
    </div>
  );
}

function FilterRow({
  label,
  active,
  options,
}: {
  label: string;
  active: string;
  options: Array<{ value: string; label: string; href: string }>;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="label-caps mr-1">{label}</span>
      {options.map((option) => (
        <Link
          key={option.value}
          to={option.href}
          className={`rounded border px-2 py-0.5 text-[11px] transition-colors ${
            active === option.value
              ? "border-brand bg-brand-soft/40 text-brand"
              : "border-cmd-border text-cmd-muted hover:border-cmd-border-strong hover:text-cmd-text"
          }`}
        >
          {option.label}
        </Link>
      ))}
    </div>
  );
}
