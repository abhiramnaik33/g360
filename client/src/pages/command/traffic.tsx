import { Link } from "react-router-dom";
import { CommandMap } from "@/components/map/command-map";
import { TrafficPlanForm } from "@/components/command/traffic-form";
import { StatTile } from "@/components/command/kpi";
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  Table,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import { PageError, PageLoading } from "@/components/page-state";
import { useApi, useTitle } from "@/lib/hooks";
import { useUser } from "@/lib/session";
import { can } from "@/lib/rbac";
import { TRAFFIC_PLAN_TYPE_LABELS, type TrafficPlanType } from "@/lib/constants";
import { formatDateTime, relativeTime } from "@/lib/utils";
import type { MapPayload } from "@/lib/map-types";
import type { TrafficIncident, TrafficPlan } from "@/lib/types";

type TrafficBoard = {
  plans: TrafficPlan[];
  incidents: TrafficIncident[];
  byType: Array<{ type: string; count: number }>;
  mapData: MapPayload;
};

const SEVERITY_TONE = { HIGH: "crit", MEDIUM: "warn", LOW: "idle" } as const;

export default function TrafficPage() {
  useTitle("Traffic");
  const user = useUser();
  const { data, loading, error, reload } = useApi<TrafficBoard>("/traffic");

  if (loading) return <PageLoading />;
  if (error || !data) {
    return <PageError message={error ?? "Traffic board unavailable"} onRetry={reload} />;
  }

  const { plans, incidents, byType, mapData } = data;
  const typeCount = (type: string) => byType.find((t) => t.type === type)?.count ?? 0;
  const openIncidents = incidents.filter((i) => ["OPEN", "RESPONDING"].includes(i.status));

  return (
    <div className="space-y-4">
      <PageHeader
        title="Traffic Management"
        subtitle="Hotspots, diversions, parking, road blocks and emergency corridors"
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        <StatTile label="Hotspots" value={typeCount("HOTSPOT")} tone="warn" />
        <StatTile label="Diversions" value={typeCount("DIVERSION")} />
        <StatTile label="Road Blocks" value={typeCount("ROAD_BLOCK")} tone="crit" />
        <StatTile
          label="Parking Zones"
          value={typeCount("PARKING") + typeCount("NO_PARKING")}
        />
        <StatTile
          label="Emergency Corridors"
          value={typeCount("EMERGENCY_CORRIDOR")}
          tone="info"
        />
        <StatTile
          label="Open Incidents"
          value={openIncidents.length}
          tone={openIncidents.length ? "crit" : "ok"}
        />
      </div>

      <Card className="overflow-hidden">
        <CardHeader
          title="Traffic Layer"
          subtitle="Every control plotted against pandals and emergency resources"
        />
        <CommandMap
          data={mapData}
          height="440px"
          initialLayers={["traffic", "incidents", "pandals", "resources", "routes"]}
          className="rounded-none border-0"
        />
      </Card>

      {can(user, "MANAGE_TRAFFIC") ? (
        <Card>
          <CardHeader
            title="Add Traffic Control"
            subtitle="Recorded on the GIS layer immediately"
          />
          <TrafficPlanForm />
        </Card>
      ) : null}

      <Card>
        <CardHeader title="Live Incidents" subtitle={`${openIncidents.length} open`} />
        {incidents.length ? (
          <Table>
            <thead>
              <tr>
                <Th>Code</Th>
                <Th>Type</Th>
                <Th>Description</Th>
                <Th>Severity</Th>
                <Th>Status</Th>
                <Th>Reported</Th>
              </tr>
            </thead>
            <tbody>
              {incidents.map((incident) => (
                <Tr key={incident.id}>
                  <Td className="code-id text-cmd-dim">{incident.incidentCode}</Td>
                  <Td className="text-cmd-text">{incident.type.replace(/_/g, " ")}</Td>
                  <Td className="max-w-96 text-xs text-cmd-muted">{incident.description}</Td>
                  <Td>
                    <Badge
                      tone={
                        SEVERITY_TONE[incident.severity as keyof typeof SEVERITY_TONE] ??
                        "neutral"
                      }
                    >
                      {incident.severity}
                    </Badge>
                  </Td>
                  <Td>
                    <Badge
                      tone={
                        incident.status === "CLEARED"
                          ? "ok"
                          : incident.status === "RESPONDING"
                            ? "warn"
                            : "crit"
                      }
                      dot
                    >
                      {incident.status}
                    </Badge>
                  </Td>
                  <Td className="whitespace-nowrap text-[11px] text-cmd-dim">
                    {relativeTime(incident.reportedAt)}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState title="No traffic incident recorded" />
        )}
      </Card>

      <Card>
        <CardHeader title="Traffic Controls" subtitle={`${plans.length} plans`} />
        {plans.length ? (
          <Table>
            <thead>
              <tr>
                <Th>Title</Th>
                <Th>Type</Th>
                <Th>Ward</Th>
                <Th>Severity</Th>
                <Th>Status</Th>
                <Th>Linked Pandal</Th>
                <Th>Created</Th>
              </tr>
            </thead>
            <tbody>
              {plans.map((plan) => (
                <Tr key={plan.id}>
                  <Td className="max-w-72">
                    <div className="truncate text-cmd-text">{plan.title}</div>
                    {plan.description ? (
                      <div className="truncate text-[11px] text-cmd-dim">
                        {plan.description}
                      </div>
                    ) : null}
                  </Td>
                  <Td className="whitespace-nowrap text-cmd-muted">
                    {TRAFFIC_PLAN_TYPE_LABELS[plan.type as TrafficPlanType] ?? plan.type}
                  </Td>
                  <Td className="text-cmd-muted">{plan.ward ?? "—"}</Td>
                  <Td>
                    <Badge
                      tone={
                        SEVERITY_TONE[plan.severity as keyof typeof SEVERITY_TONE] ?? "neutral"
                      }
                    >
                      {plan.severity}
                    </Badge>
                  </Td>
                  <Td>
                    <Badge
                      tone={
                        plan.status === "ACTIVE"
                          ? "ok"
                          : plan.status === "PLANNED"
                            ? "info"
                            : "idle"
                      }
                      dot
                    >
                      {plan.status}
                    </Badge>
                  </Td>
                  <Td className="max-w-40">
                    {plan.pandal ? (
                      <Link
                        to={`/pandals/${plan.pandal.id}`}
                        className="truncate text-brand hover:underline"
                      >
                        {plan.pandal.name}
                      </Link>
                    ) : (
                      <span className="text-cmd-dim">—</span>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap text-[11px] text-cmd-dim">
                    {formatDateTime(plan.activeFrom)}
                    {plan.createdBy ? ` · ${plan.createdBy.name}` : ""}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState title="No traffic control has been created" />
        )}
      </Card>
    </div>
  );
}
