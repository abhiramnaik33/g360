import { Link } from "react-router-dom";
import { ComplaintStatusBadge, PriorityBadge, SlaBadge } from "@/components/command/status";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { PageError, PageLoading } from "@/components/page-state";
import { useApi, useTitle } from "@/lib/hooks";
import { useUser } from "@/lib/session";
import { COMPLAINT_CATEGORY_LABELS, type ComplaintCategory } from "@/lib/constants";
import { relativeTime } from "@/lib/utils";
import type { Complaint, FieldHome } from "@/lib/types";

export default function OfficerComplaintsPage() {
  useTitle("My Complaints");
  const user = useUser();
  const { data, loading, error, reload } = useApi<FieldHome>("/field/home");

  if (loading) return <PageLoading />;
  if (error || !data) {
    return <PageError message={error ?? "Field data unavailable"} onRetry={reload} />;
  }

  // The assignment lives inside the complaint, so "mine" is decided per row.
  const mine = (complaint: Complaint) =>
    complaint.assignments?.find((a) => a.assignedTo === user.id) ?? null;

  const active = data.assignments.filter((c) => mine(c)?.status === "ACTIVE");
  const past = data.assignments.filter((c) => mine(c)?.status !== "ACTIVE");

  return (
    <div className="space-y-3">
      <PageHeader
        title="My Complaints"
        subtitle={`${active.length} active · ${past.length} completed`}
      />

      {active.length ? (
        active.map((complaint) => <ComplaintCard key={complaint.id} complaint={complaint} />)
      ) : (
        <EmptyState title="Nothing assigned to you right now" />
      )}

      {past.length ? (
        <>
          <div className="label-caps pt-2">Completed</div>
          {past.map((complaint) => (
            <ComplaintCard key={complaint.id} complaint={complaint} muted />
          ))}
        </>
      ) : null}
    </div>
  );
}

function ComplaintCard({ complaint, muted = false }: { complaint: Complaint; muted?: boolean }) {
  return (
    <Card className={muted ? "opacity-60" : undefined}>
      <Link
        to={`/officer/complaints/${complaint.id}`}
        className="block p-3 active:bg-cmd-surface-2"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="code-id text-cmd-dim">{complaint.complaintCode}</span>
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
        <div className="mt-1.5 text-sm font-medium text-cmd-text">
          {COMPLAINT_CATEGORY_LABELS[complaint.category as ComplaintCategory] ??
            complaint.category}
        </div>
        <p className="mt-0.5 line-clamp-2 text-xs text-cmd-muted">{complaint.description}</p>
        <p className="mt-1 truncate text-[11px] text-cmd-dim">
          {complaint.pandal?.name ?? "Unlinked"} · {relativeTime(complaint.reportedAt)}
        </p>
      </Link>
    </Card>
  );
}
