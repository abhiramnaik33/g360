import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireCapability } from "@/lib/auth/rbac";
import { ImmersionControls } from "@/components/command/immersion-controls";
import { ImmersionStatusBadge, RiskBadge } from "@/components/command/status";
import { Timeline } from "@/components/command/timeline";
import { CommandMap } from "@/components/map/command-map";
import { getMapPayload } from "@/lib/services/map";
import {
  Badge,
  Card,
  CardBody,
  CardHeader,
  DataList,
  PageHeader,
} from "@/components/ui";
import {
  IMMERSION_LIFECYCLE,
  IMMERSION_STATUS_LABELS,
  VEHICLE_TYPE_LABELS,
  type ImmersionStatus,
} from "@/lib/constants/domain";
import { formatDate, formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata(
  props: PageProps<"/immersion/[id]">,
): Promise<Metadata> {
  const { id } = await props.params;
  const plan = await prisma.immersionPlan.findUnique({
    where: { id },
    select: { immersionCode: true },
  });
  return { title: plan?.immersionCode ?? "Immersion" };
}

export default async function ImmersionDetailPage(
  props: PageProps<"/immersion/[id]">,
) {
  const { id } = await props.params;
  const user = await requireCapability("MANAGE_IMMERSION");

  const [plan, slots, mapData] = await Promise.all([
    prisma.immersionPlan.findUnique({
      where: { id },
      include: {
        slot: true,
        pandal: {
          include: {
            location: true,
            organisation: { select: { name: true, presidentName: true, presidentPhone: true } },
            policeStation: { select: { name: true } },
          },
        },
      },
    }),
    prisma.immersionSlot.findMany({
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
    }),
    getMapPayload(await requireCapability("VIEW_ALL_PANDALS")),
  ]);

  if (!plan) notFound();

  const timeline = await prisma.auditLog.findMany({
    where: { entityId: plan.id },
    orderBy: { createdAt: "desc" },
  });

  const stageIndex = IMMERSION_LIFECYCLE.indexOf(plan.status as ImmersionStatus);

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumb={
          <div className="flex items-center gap-2 text-xs text-cmd-dim">
            <Link href="/immersion" className="hover:text-brand">
              Immersion
            </Link>
            <span>/</span>
            <span className="code-id">{plan.immersionCode}</span>
          </div>
        }
        title={plan.pandal.name}
        subtitle={`${plan.pandal.organisation.name} · ${plan.pandal.location?.ward ?? "—"}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ImmersionStatusBadge status={plan.status} />
            <Badge tone="neutral">Police: {plan.policeStatus}</Badge>
            {plan.escortRequired ? <Badge tone="warn">Escort required</Badge> : null}
            <RiskBadge
              score={plan.pandal.currentRiskScore}
              level={plan.pandal.currentRiskLevel}
            />
          </div>
        }
      />

      {/* Lifecycle progress */}
      <Card>
        <CardBody>
          <ol className="flex flex-wrap items-center gap-1">
            {IMMERSION_LIFECYCLE.map((stage, index) => {
              const done = stageIndex >= index;
              return (
                <li key={stage} className="flex items-center gap-1">
                  <span
                    className={`rounded-card border px-2.5 py-1 text-[11px] ${
                      done
                        ? "border-status-ok/40 bg-status-ok-soft text-status-ok"
                        : "border-cmd-border text-cmd-dim"
                    }`}
                  >
                    {IMMERSION_STATUS_LABELS[stage as ImmersionStatus]}
                  </span>
                  {index < IMMERSION_LIFECYCLE.length - 1 ? (
                    <span className="text-cmd-border-strong">→</span>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card className="overflow-hidden">
            <CardHeader
              title="Route"
              subtitle={
                plan.slot
                  ? `${plan.pandal.location?.address ?? "Pandal"} → ${plan.slot.immersionPointName}`
                  : "Allocate a slot to plot the route"
              }
            />
            <CommandMap
              data={mapData}
              height="320px"
              showFilters={false}
              initialLayers={["pandals", "routes", "traffic", "resources"]}
              focus={
                plan.pandal.location
                  ? {
                      lat: plan.pandal.location.latitude,
                      lng: plan.pandal.location.longitude,
                      zoom: 13,
                    }
                  : undefined
              }
              className="rounded-none border-0 border-b border-cmd-border"
            />
            <CardBody>
              <DataList
                columns={3}
                items={[
                  { label: "Holding Area", value: plan.holdingAreaName ?? "Not assigned" },
                  { label: "Route Distance", value: plan.routeDistanceKm ? `${plan.routeDistanceKm} km` : "—" },
                  { label: "Immersion Point", value: plan.slot?.immersionPointName ?? "—" },
                ]}
              />
              {plan.trafficControls ? (
                <div className="mt-3">
                  <div className="label-caps">Traffic Controls</div>
                  <p className="mt-1 text-sm text-cmd-text">
                    {plan.trafficControls}
                  </p>
                </div>
              ) : null}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Vehicle & Party" />
            <CardBody>
              <DataList
                columns={2}
                items={[
                  { label: "Vehicle Type", value: VEHICLE_TYPE_LABELS[plan.vehicleType] ?? plan.vehicleType },
                  { label: "Vehicle Number", value: plan.vehicleNumber ?? "—" },
                  { label: "Driver", value: plan.driverName ?? "—" },
                  { label: "Driver Phone", value: plan.driverPhone ?? "—" },
                  { label: "Persons Accompanying", value: String(plan.personCount) },
                  { label: "Escort", value: plan.escortRequired ? "Required" : "Not required" },
                  { label: "Organiser", value: `${plan.pandal.organisation.presidentName} · ${plan.pandal.organisation.presidentPhone}` },
                  { label: "Police Station", value: plan.pandal.policeStation?.name ?? "—" },
                ]}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Movement Log" />
            <CardBody>
              <Timeline
                entries={timeline.map((log) => ({
                  id: log.id,
                  action: log.action,
                  summary: log.summary,
                  actorName: log.actorName,
                  actorRole: log.actorRole,
                  departmentCode: log.departmentCode,
                  createdAt: log.createdAt,
                }))}
                emptyMessage="No movement recorded for this immersion yet."
              />
            </CardBody>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Schedule" />
            <CardBody>
              <DataList
                columns={1}
                items={[
                  { label: "Requested Date", value: formatDate(plan.requestedDate) },
                  {
                    label: "Allocated Slot",
                    value: plan.slot
                      ? `${plan.slot.startTime} – ${plan.slot.endTime}`
                      : "Not allocated",
                  },
                  { label: "Departed", value: formatDateTime(plan.departedAt) },
                  { label: "Arrived", value: formatDateTime(plan.arrivedAt) },
                  { label: "Completed", value: formatDateTime(plan.completedAt) },
                ]}
              />
              {plan.remarks ? (
                <p className="mt-3 text-xs text-cmd-muted">{plan.remarks}</p>
              ) : null}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Controls" subtitle="Advance the immersion" />
            <CardBody>
              <ImmersionControls
                planId={plan.id}
                status={plan.status}
                currentSlotId={plan.slotId}
                holdingArea={plan.holdingAreaName}
                trafficControls={plan.trafficControls}
                routeDistanceKm={plan.routeDistanceKm}
                slots={slots.map((slot) => ({
                  id: slot.id,
                  slotCode: slot.slotCode,
                  date: slot.date.toDateString(),
                  startTime: slot.startTime,
                  endTime: slot.endTime,
                  immersionPointName: slot.immersionPointName,
                  capacity: slot.capacity,
                  allocated: slot.allocated,
                }))}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Pandal" />
            <CardBody>
              <Link
                href={`/pandals/${plan.pandal.id}`}
                className="text-sm font-medium text-brand hover:underline"
              >
                {plan.pandal.name}
              </Link>
              <div className="code-id mt-0.5 text-cmd-dim">
                {plan.pandal.pandalCode}
              </div>
              <p className="mt-1 text-[11px] text-cmd-muted">
                {plan.pandal.location?.address}
              </p>
              <p className="mt-1 text-[11px] text-cmd-dim">
                Signed in as {user.name}
              </p>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
