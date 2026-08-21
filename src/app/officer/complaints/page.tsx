import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireCapability } from "@/lib/auth/rbac";
import {
  ComplaintStatusBadge,
  PriorityBadge,
  SlaBadge,
} from "@/components/command/status";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import {
  COMPLAINT_CATEGORY_LABELS,
  type ComplaintCategory,
} from "@/lib/constants/domain";
import { relativeTime } from "@/lib/utils";

export const metadata: Metadata = { title: "My Complaints" };
export const dynamic = "force-dynamic";

export default async function OfficerComplaintsPage() {
  const user = await requireCapability("USE_FIELD_APP");

  const assignments = await prisma.complaintAssignment.findMany({
    where: { assignedToUserId: user.id },
    include: {
      complaint: {
        include: {
          pandal: { select: { id: true, name: true, pandalCode: true } },
        },
      },
    },
    orderBy: [{ status: "asc" }, { assignedAt: "desc" }],
    take: 60,
  });

  const active = assignments.filter((a) => a.status === "ACTIVE");
  const past = assignments.filter((a) => a.status !== "ACTIVE");

  return (
    <div className="space-y-3">
      <PageHeader
        title="My Complaints"
        subtitle={`${active.length} active · ${past.length} completed`}
      />

      {active.length ? (
        active.map((assignment) => (
          <ComplaintCard key={assignment.id} assignment={assignment} />
        ))
      ) : (
        <EmptyState title="Nothing assigned to you right now" />
      )}

      {past.length ? (
        <>
          <div className="label-caps pt-2">Completed</div>
          {past.map((assignment) => (
            <ComplaintCard key={assignment.id} assignment={assignment} muted />
          ))}
        </>
      ) : null}
    </div>
  );
}

type Assignment = Awaited<
  ReturnType<typeof prisma.complaintAssignment.findMany<{
    include: {
      complaint: { include: { pandal: { select: { id: true; name: true; pandalCode: true } } } };
    };
  }>>
>[number];

function ComplaintCard({
  assignment,
  muted = false,
}: {
  assignment: Assignment;
  muted?: boolean;
}) {
  const complaint = assignment.complaint;
  return (
    <Card className={muted ? "opacity-60" : undefined}>
      <Link
        href={`/officer/complaints/${complaint.id}`}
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
        <p className="mt-0.5 line-clamp-2 text-xs text-cmd-muted">
          {complaint.description}
        </p>
        <p className="mt-1 truncate text-[11px] text-cmd-dim">
          {complaint.pandal?.name ?? "Unlinked"} ·{" "}
          {relativeTime(complaint.reportedAt)}
        </p>
      </Link>
    </Card>
  );
}
