import { Link } from "react-router-dom";
import { AlertTriangle, ClipboardCheck, MapPin, MessageSquareWarning } from "lucide-react";
import {
  ComplaintStatusBadge,
  PriorityBadge,
  RiskBadge,
  SlaBadge,
} from "@/components/command/status";
import { Card, EmptyState } from "@/components/ui";
import { PageError, PageLoading } from "@/components/page-state";
import { useApi, useGeolocation, useTitle } from "@/lib/hooks";
import { useUser } from "@/lib/session";
import { query as toQuery } from "@/lib/api";
import { COMPLAINT_CATEGORY_LABELS, type ComplaintCategory } from "@/lib/constants";
import { formatDistance, relativeTime } from "@/lib/utils";
import type { FieldHome } from "@/lib/types";

export default function OfficerHomePage() {
  useTitle("Field App");
  const user = useUser();
  // Distances improve once the officer shares their position; the station is
  // the fallback origin until then.
  const { position } = useGeolocation();

  const { data, loading, error, reload } = useApi<FieldHome>(
    `/field/home${toQuery({ lat: position?.lat, lng: position?.lng })}`,
  );

  if (loading) return <PageLoading />;
  if (error || !data) {
    return <PageError message={error ?? "Field data unavailable"} onRetry={reload} />;
  }

  const { nearby, assignments, counts, station } = data;
  const urgent = assignments.slice(0, 3);
  const dueInspections = nearby.filter((p) => p.inspectionDue).slice(0, 4);

  return (
    <div className="space-y-3">
      <div className="rounded-card border border-cmd-border bg-cmd-surface px-3 py-2.5">
        <div className="label-caps">On duty</div>
        <div className="mt-0.5 text-sm font-semibold text-cmd-text">{user.name}</div>
        <div className="text-[11px] text-cmd-dim">
          {user.rank ?? "Officer"} · {station?.name ?? "Station not assigned"}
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
          <span className="text-sm font-semibold text-cmd-text">My Complaints</span>
          <Link to="/officer/complaints" className="text-[11px] text-brand">
            See all →
          </Link>
        </div>
        {urgent.length ? (
          <ul className="divide-y divide-cmd-border">
            {urgent.map((complaint) => (
              <li key={complaint.id}>
                <Link
                  to={`/officer/complaints/${complaint.id}`}
                  className="block px-3 py-2.5 active:bg-cmd-surface-2"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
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
                  <div className="mt-1 text-sm text-cmd-text">
                    {COMPLAINT_CATEGORY_LABELS[complaint.category as ComplaintCategory] ??
                      complaint.category}
                  </div>
                  <div className="truncate text-[11px] text-cmd-dim">
                    {complaint.pandal?.name ?? "Unlinked"} ·{" "}
                    {relativeTime(complaint.reportedAt)}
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
          <span className="text-sm font-semibold text-cmd-text">Inspections Due</span>
          <Link to="/officer/inspections" className="text-[11px] text-brand">
            See all →
          </Link>
        </div>
        {dueInspections.length ? (
          <ul className="divide-y divide-cmd-border">
            {dueInspections.map((pandal) => (
              <li key={pandal.id}>
                <Link
                  to={`/officer/inspections/new?pandal=${pandal.id}`}
                  className="flex items-center gap-2.5 px-3 py-2.5 active:bg-cmd-surface-2"
                >
                  <RiskBadge score={pandal.riskScore} level={pandal.riskLevel} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm text-cmd-text">{pandal.name}</div>
                    <div className="text-[11px] text-cmd-dim">
                      {pandal.distanceM != null ? formatDistance(pandal.distanceM) : pandal.ward}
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
      to={href}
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
