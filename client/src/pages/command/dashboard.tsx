import { Link } from "react-router-dom";
import {
  AlertTriangle,
  MessageSquareWarning,
  ShieldCheck,
  Truck,
  Users,
  Waves,
} from "lucide-react";
import { CommandMap } from "@/components/map/command-map";
import { KpiGroup } from "@/components/command/kpi";
import {
  ComplaintStatusBadge,
  PriorityBadge,
  RiskBadge,
  SlaBadge,
} from "@/components/command/status";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { PageError, PageLoading } from "@/components/page-state";
import { useApi, useTitle } from "@/lib/hooks";
import { useUser } from "@/lib/session";
import { COMPLAINT_CATEGORY_LABELS, type ComplaintCategory } from "@/lib/constants";
import { formatMinutes, relativeTime } from "@/lib/utils";
import type { MapPayload } from "@/lib/map-types";
import type { CommandKpis, AttentionPandal, QueuedComplaint } from "@/lib/types";

type DashboardPayload = {
  kpis: CommandKpis;
  attention: AttentionPandal[];
  complaints: QueuedComplaint[];
};

export default function DashboardPage() {
  useTitle("Command Centre");
  const user = useUser();

  const dashboard = useApi<DashboardPayload>("/command/dashboard");
  const map = useApi<MapPayload>("/command/map");

  if (dashboard.loading) return <PageLoading label="Building the operational picture…" />;
  if (dashboard.error || !dashboard.data) {
    return <PageError message={dashboard.error ?? "Dashboard unavailable"} onRetry={dashboard.reload} />;
  }

  const { kpis, attention, complaints: liveComplaints } = dashboard.data;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Command Centre"
        subtitle={
          user.policeStationName
            ? `${user.policeStationName} · live operational picture`
            : "District-wide live operational picture"
        }
        actions={
          <span className="flex items-center gap-2 rounded-card border border-cmd-border bg-cmd-surface px-3 py-1.5 text-xs text-cmd-muted">
            <span className="h-2 w-2 animate-pulse rounded-full bg-status-ok" />
            Live
          </span>
        }
      />

      {/* ---- KPI BAND ---- */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <KpiGroup
          title="Pandals"
          icon={<ShieldCheck className="h-3.5 w-3.5" />}
          href="/pandals"
          primary={{ label: "registered", value: kpis.pandals.total }}
          metrics={[
            { label: "Approved", value: kpis.pandals.approved, tone: "ok", href: "/pandals?status=APPROVED" },
            { label: "Pending", value: kpis.pandals.pending, tone: "warn", href: "/pandals?status=PENDING" },
            { label: "Expired", value: kpis.pandals.expired, tone: "crit", href: "/pandals?status=EXPIRED" },
            { label: "Loc. mismatch", value: kpis.pandals.locationMismatch, tone: kpis.pandals.locationMismatch ? "crit" : "default", href: "/pandals?mismatch=1" },
          ]}
        />

        <KpiGroup
          title="Safety"
          icon={<AlertTriangle className="h-3.5 w-3.5" />}
          href="/risk"
          primary={{
            label: "high risk",
            value: kpis.safety.highRisk,
            tone: kpis.safety.highRisk ? "crit" : "ok",
          }}
          metrics={[
            { label: "Medium risk", value: kpis.safety.mediumRisk, tone: "warn" },
            { label: "Low risk", value: kpis.safety.lowRisk, tone: "ok" },
            { label: "Inspections due", value: kpis.safety.inspectionsDue, tone: kpis.safety.inspectionsDue ? "warn" : "ok", href: "/inspections" },
            { label: "Safety issues", value: kpis.safety.criticalIssues, tone: kpis.safety.criticalIssues ? "crit" : "default" },
          ]}
        />

        <KpiGroup
          title="Citizen"
          icon={<MessageSquareWarning className="h-3.5 w-3.5" />}
          href="/complaints"
          primary={{ label: "complaints", value: kpis.citizen.total }}
          metrics={[
            { label: "Open", value: kpis.citizen.open, tone: kpis.citizen.open ? "warn" : "ok", href: "/complaints?status=OPEN" },
            { label: "Resolved", value: kpis.citizen.resolved, tone: "ok" },
            { label: "Overdue", value: kpis.citizen.overdue, tone: kpis.citizen.overdue ? "crit" : "ok", href: "/complaints?overdue=1" },
            { label: "Avg response", value: formatMinutes(kpis.citizen.avgResponseMinutes) },
          ]}
        />

        <KpiGroup
          title="Traffic"
          icon={<Truck className="h-3.5 w-3.5" />}
          href="/traffic"
          primary={{ label: "hotspots", value: kpis.traffic.hotspots, tone: "warn" }}
          metrics={[
            { label: "Diversions", value: kpis.traffic.diversions },
            { label: "Road blocks", value: kpis.traffic.roadBlocks },
            { label: "Corridors", value: kpis.traffic.corridors, tone: "info" },
            { label: "Open incidents", value: kpis.traffic.openIncidents, tone: kpis.traffic.openIncidents ? "crit" : "ok" },
          ]}
        />

        <KpiGroup
          title="Crowd"
          icon={<Users className="h-3.5 w-3.5" />}
          primary={{ label: "peak pandals", value: kpis.crowd.peakPandals, tone: "warn" }}
          metrics={[
            { label: "Density alerts", value: kpis.crowd.densityAlerts, tone: kpis.crowd.densityAlerts ? "crit" : "ok" },
            { label: "Resource needs", value: kpis.crowd.resourceNeeds, tone: kpis.crowd.resourceNeeds ? "warn" : "ok" },
            { label: "Inspected", value: kpis.safety.inspectedRecently, tone: "ok" },
            { label: "Escalated", value: kpis.citizen.escalated, tone: kpis.citizen.escalated ? "crit" : "default" },
          ]}
        />

        <KpiGroup
          title="Immersion"
          icon={<Waves className="h-3.5 w-3.5" />}
          href="/immersion"
          primary={{ label: "vehicles", value: kpis.immersion.vehicles }}
          metrics={[
            { label: "Slots", value: `${kpis.immersion.slotAllocated}/${kpis.immersion.slotCapacity}` },
            { label: "Routes set", value: kpis.immersion.routesAssigned, tone: "info" },
            { label: "In transit", value: kpis.immersion.inTransit, tone: kpis.immersion.inTransit ? "warn" : "default" },
            { label: "Completed", value: kpis.immersion.completed, tone: "ok" },
          ]}
        />
      </section>

      {/* ---- MAP ---- */}
      <Card className="overflow-hidden">
        <CardHeader
          title="Live GIS Command Map"
          subtitle="Pandal markers, complaint heat, traffic controls, emergency resources and immersion routes"
          action={
            <Link to="/map" className="text-xs font-medium text-brand hover:underline">
              Open full map →
            </Link>
          }
        />
        {map.data ? (
          <CommandMap data={map.data} height="520px" className="rounded-none border-0" />
        ) : (
          <PageLoading label="Loading map layers…" />
        )}
      </Card>

      {/* ---- QUEUES ---- */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Attention list */}
        <Card>
          <CardHeader
            title="Pandals Requiring Attention"
            subtitle="Ranked by live risk score"
            action={
              <Link to="/risk" className="text-xs font-medium text-brand hover:underline">
                Risk register →
              </Link>
            }
          />
          {attention.length ? (
            <ul className="divide-y divide-cmd-border">
              {attention.map((pandal) => (
                <li key={pandal.id}>
                  <Link
                    to={`/pandals/${pandal.id}`}
                    className="flex items-center gap-3 px-4 py-2.5 hover:bg-cmd-surface-2"
                  >
                    <RiskBadge score={pandal.currentRiskScore} level={pandal.currentRiskLevel} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-cmd-text">
                        {pandal.name}
                      </div>
                      <div className="truncate text-[11px] text-cmd-dim">
                        {pandal.location?.ward} · {pandal.policeStation?.name ?? "—"}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      {pandal.openComplaints > 0 ? (
                        <div className="text-xs font-semibold text-status-crit tabular">
                          {pandal.openComplaints} open
                        </div>
                      ) : null}
                      {pandal.locationMismatch ? (
                        <div className="text-[10px] uppercase tracking-wide text-status-crit">
                          Mismatch
                        </div>
                      ) : null}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="No pandal is currently flagged"
              message="No high-risk score, open complaint or location mismatch in your scope."
            />
          )}
        </Card>

        {/* Live complaint queue */}
        <Card>
          <CardHeader
            title="Live Complaint Queue"
            subtitle="Ordered by SLA deadline — soonest first"
            action={
              <Link to="/complaints" className="text-xs font-medium text-brand hover:underline">
                All complaints →
              </Link>
            }
          />
          {liveComplaints.length ? (
            <ul className="divide-y divide-cmd-border">
              {liveComplaints.map((complaint) => {
                const active = complaint.assignments?.find((a) => a.status === "ACTIVE");
                return (
                  <li key={complaint.id}>
                    <Link
                      to={`/complaints/${complaint.id}`}
                      className="block px-4 py-2.5 hover:bg-cmd-surface-2"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="code-id text-cmd-muted">{complaint.complaintCode}</span>
                        <PriorityBadge priority={complaint.priority} />
                        <ComplaintStatusBadge status={complaint.status} />
                        <span className="ml-auto">
                          <SlaBadge dueAt={complaint.slaDueAt} breached={complaint.slaBreached} />
                        </span>
                      </div>
                      <div className="mt-1 truncate text-sm text-cmd-text">
                        {COMPLAINT_CATEGORY_LABELS[complaint.category as ComplaintCategory] ??
                          complaint.category}
                        {" — "}
                        <span className="text-cmd-muted">{complaint.description}</span>
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-cmd-dim">
                        {complaint.pandal?.name ?? "Unlinked"} ·{" "}
                        {relativeTime(complaint.reportedAt)}
                        {active ? ` · ${active.assignedToName}` : " · unassigned"}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState title="No open complaints" message="Everything is closed." />
          )}
        </Card>
      </section>
    </div>
  );
}
