import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { can, requireCapability } from "@/lib/auth/rbac";
import { getMapPayload } from "@/lib/services/map";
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
import {
  TRAFFIC_PLAN_TYPE_LABELS,
  type TrafficPlanType,
} from "@/lib/constants/domain";
import { formatDateTime, relativeTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Traffic" };
export const dynamic = "force-dynamic";

const SEVERITY_TONE = { HIGH: "crit", MEDIUM: "warn", LOW: "idle" } as const;

export default async function TrafficPage() {
  const user = await requireCapability("VIEW_TRAFFIC");

  const [plans, incidents, byType, mapData] = await Promise.all([
    prisma.trafficPlan.findMany({
      include: {
        pandal: { select: { id: true, name: true } },
        createdBy: { select: { name: true } },
        _count: { select: { incidents: true } },
      },
      orderBy: [{ status: "asc" }, { severity: "desc" }],
    }),
    prisma.trafficIncident.findMany({
      include: { pandal: { select: { id: true, name: true } } },
      orderBy: { reportedAt: "desc" },
      take: 30,
    }),
    prisma.trafficPlan.groupBy({
      by: ["type"],
      where: { status: { in: ["ACTIVE", "PLANNED"] } },
      _count: true,
    }),
    getMapPayload(user),
  ]);

  const typeCount = (type: string) =>
    byType.find((t) => t.type === type)?._count ?? 0;
  const openIncidents = incidents.filter((i) =>
    ["OPEN", "RESPONDING"].includes(i.status),
  );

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
        <StatTile label="Parking Zones" value={typeCount("PARKING") + typeCount("NO_PARKING")} />
        <StatTile label="Emergency Corridors" value={typeCount("EMERGENCY_CORRIDOR")} tone="info" />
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
                  <Td className="text-cmd-text">
                    {incident.type.replace(/_/g, " ")}
                  </Td>
                  <Td className="max-w-96 text-xs text-cmd-muted">
                    {incident.description}
                  </Td>
                  <Td>
                    <Badge tone={SEVERITY_TONE[incident.severity as keyof typeof SEVERITY_TONE] ?? "neutral"}>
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
                    <Badge tone={SEVERITY_TONE[plan.severity as keyof typeof SEVERITY_TONE] ?? "neutral"}>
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
                        href={`/pandals/${plan.pandal.id}`}
                        className="truncate text-brand hover:underline"
                      >
                        {plan.pandal.name}
                      </Link>
                    ) : (
                      <span className="text-cmd-dim">—</span>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap text-[11px] text-cmd-dim">
                    {formatDateTime(plan.createdAt)}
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
