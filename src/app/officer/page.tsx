import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ClipboardCheck, MapPin, MessageSquareWarning } from "lucide-react";
import { requireCapability } from "@/lib/auth/rbac";
import { getFieldHome } from "@/lib/services/field";
import {
  ComplaintStatusBadge,
  PriorityBadge,
  RiskBadge,
  SlaBadge,
} from "@/components/command/status";
import { Card, EmptyState } from "@/components/ui";
import {
  COMPLAINT_CATEGORY_LABELS,
  type ComplaintCategory,
} from "@/lib/constants/domain";
import { formatDistance, relativeTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Field App" };
export const dynamic = "force-dynamic";

export default async function OfficerHomePage() {
  const user = await requireCapability("USE_FIELD_APP");
  const { nearby, assignments, counts, station } = await getFieldHome(user);

  const urgent = assignments.slice(0, 3);
  const dueInspections = nearby.filter((p) => p.inspectionDue).slice(0, 4);

  return (
    <div className="space-y-3">
      <div className="rounded-card border border-cmd-border bg-cmd-surface px-3 py-2.5">
        <div className="label-caps">On duty</div>
        <div className="mt-0.5 text-sm font-semibold text-cmd-text">
          {user.name}
        </div>
        <div className="text-[11px] text-cmd-dim">
          {user.rank ?? "Officer"} ·{" "}
          {station?.name ?? "Station not assigned"}
          {user.beat ? ` · Beat ${user.beat}` : ""}
        </div>
      </div>

      {/* Quick counters — each is a link into the relevant queue */}
      <div className="grid grid-cols-2 gap-2">
        <Tile
          href="/officer/nearby"
          icon={<MapPin className="h-4 w-4" />}
          label="Nearby Pandals"
          value={counts.nearby}
        />
        <Tile
          href="/officer/complaints"
          icon={<MessageSquareWarning className="h-4 w-4" />}
          label="Assigned to me"
          value={counts.assigned}
          tone={counts.assigned ? "crit" : "ok"}
        />
        <Tile
          href="/officer/inspections"
          icon={<ClipboardCheck className="h-4 w-4" />}
          label="Inspections Due"
          value={counts.inspectionsDue}
          tone={counts.inspectionsDue ? "warn" : "ok"}
        />
        <Tile
          href="/officer/nearby?filter=high"
          icon={<AlertTriangle className="h-4 w-4" />}
          label="High Risk"
          value={counts.highRisk}
          tone={counts.highRisk ? "crit" : "ok"}
        />
      </div>

      {/* Assigned complaints */}
      <Card>
        <div className="flex items-center justify-between border-b border-cmd-border px-3 py-2">
          <span className="text-sm font-semibold text-cmd-text">
            My Complaints
          </span>
          <Link href="/officer/complaints" className="text-[11px] text-brand">
            See all →
          </Link>
        </div>
        {urgent.length ? (
          <ul className="divide-y divide-cmd-border">
            {urgent.map((assignment) => (
              <li key={assignment.id}>
                <Link
                  href={`/officer/complaints/${assignment.complaint.id}`}
                  className="block px-3 py-2.5 active:bg-cmd-surface-2"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <PriorityBadge priority={assignment.complaint.priority} />
                    <ComplaintStatusBadge status={assignment.complaint.status} />
                    <span className="ml-auto">
                      <SlaBadge
                        dueAt={assignment.complaint.slaDueAt}
                        resolvedAt={assignment.complaint.resolvedAt}
                        breached={assignment.complaint.slaBreached}
                      />
                    </span>
                  </div>
                  <div className="mt-1 text-sm text-cmd-text">
                    {COMPLAINT_CATEGORY_LABELS[
                      assignment.complaint.category as ComplaintCategory
                    ] ?? assignment.complaint.category}
                  </div>
                  <div className="truncate text-[11px] text-cmd-dim">
                    {assignment.complaint.pandal?.name ?? "Unlinked"} ·{" "}
                    {relativeTime(assignment.complaint.reportedAt)}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Nothing assigned to you right now" />
        )}
      </Card>

      {/* Inspections due */}
      <Card>
        <div className="flex items-center justify-between border-b border-cmd-border px-3 py-2">
          <span className="text-sm font-semibold text-cmd-text">
            Inspections Due
          </span>
          <Link href="/officer/inspections" className="text-[11px] text-brand">
            See all →
          </Link>
        </div>
        {dueInspections.length ? (
          <ul className="divide-y divide-cmd-border">
            {dueInspections.map((pandal) => (
              <li key={pandal.id}>
                <Link
                  href={`/officer/inspections/new?pandal=${pandal.id}`}
                  className="flex items-center gap-2.5 px-3 py-2.5 active:bg-cmd-surface-2"
                >
                  <RiskBadge score={pandal.riskScore} level={pandal.riskLevel} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm text-cmd-text">
                      {pandal.name}
                    </div>
                    <div className="text-[11px] text-cmd-dim">
                      {pandal.distanceM != null
                        ? formatDistance(pandal.distanceM)
                        : pandal.ward}
                      {pandal.lastInspectionAt
                        ? ` · last ${relativeTime(pandal.lastInspectionAt)}`
                        : " · never inspected"}
                    </div>
                  </div>
                  <span className="shrink-0 rounded bg-brand px-2 py-1 text-[10px] font-bold text-cmd-bg">
                    INSPECT
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="All nearby pandals are freshly inspected" />
        )}
      </Card>
    </div>
  );
}

function Tile({
  href,
  icon,
  label,
  value,
  tone = "default",
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  value: number;
  tone?: "default" | "ok" | "warn" | "crit";
}) {
  const colour = {
    default: "text-cmd-text",
    ok: "text-status-ok",
    warn: "text-status-warn",
    crit: "text-status-crit",
  }[tone];

  return (
    <Link
      href={href}
      className="rounded-card border border-cmd-border bg-cmd-surface px-3 py-2.5 active:bg-cmd-surface-2"
    >
      <div className="flex items-center gap-1.5 text-cmd-dim">
        {icon}
        <span className="text-[10px] uppercase tracking-wider">{label}</span>
      </div>
      <div className={`mt-1 text-2xl font-bold tabular ${colour}`}>{value}</div>
    </Link>
  );
}
