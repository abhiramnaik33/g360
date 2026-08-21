import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireCapability } from "@/lib/auth/rbac";
import { ImmersionStatusBadge } from "@/components/command/status";
import { StatTile } from "@/components/command/kpi";
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  ProgressBar,
  Table,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import {
  IMMERSION_LIFECYCLE,
  IMMERSION_STATUS_LABELS,
  VEHICLE_TYPE_LABELS,
  type ImmersionStatus,
} from "@/lib/constants/domain";
import { formatDate, pct } from "@/lib/utils";

export const metadata: Metadata = { title: "Immersion" };
export const dynamic = "force-dynamic";

export default async function ImmersionPage() {
  await requireCapability("MANAGE_IMMERSION");

  const [plans, slots, byStatus] = await Promise.all([
    prisma.immersionPlan.findMany({
      include: {
        pandal: {
          select: {
            id: true,
            name: true,
            pandalCode: true,
            expectedDailyFootfall: true,
            location: { select: { ward: true } },
          },
        },
        slot: true,
      },
      orderBy: [{ requestedDate: "asc" }, { immersionCode: "asc" }],
    }),
    prisma.immersionSlot.findMany({
      include: { _count: { select: { plans: true } } },
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
    }),
    prisma.immersionPlan.groupBy({ by: ["status"], _count: true }),
  ]);

  const countFor = (key: string) =>
    byStatus.find((s) => s.status === key)?._count ?? 0;

  const capacity = slots.reduce((n, s) => n + s.capacity, 0);
  const allocated = slots.reduce((n, s) => n + s.allocated, 0);
  const completed = countFor("COMPLETED");

  // Group slots by day for the allocation board.
  const days = [...new Set(slots.map((s) => s.date.toDateString()))];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Immersion Management"
        subtitle="Register → Allocate → Route → Verify → Monitor → Close"
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        <StatTile label="Vehicles" value={plans.length} />
        <StatTile label="Awaiting Slot" value={countFor("REGISTERED")} tone={countFor("REGISTERED") ? "warn" : "ok"} />
        <StatTile label="Routed" value={countFor("ROUTE_ASSIGNED") + countFor("VERIFIED")} tone="info" />
        <StatTile label="In Transit" value={countFor("IN_PROGRESS")} tone={countFor("IN_PROGRESS") ? "warn" : "default"} />
        <StatTile label="Completed" value={completed} tone="ok" />
        <StatTile
          label="Slot Utilisation"
          value={`${pct(allocated, capacity)}%`}
          hint={`${allocated} of ${capacity} places`}
        />
      </div>

      {/* Lifecycle funnel */}
      <Card>
        <CardHeader
          title="Lifecycle"
          subtitle="Where the registered vehicles currently sit"
        />
        <div className="grid grid-cols-2 gap-3 p-4 md:grid-cols-6">
          {IMMERSION_LIFECYCLE.map((stage) => {
            const value = countFor(stage);
            return (
              <div key={stage}>
                <div className="label-caps truncate">
                  {IMMERSION_STATUS_LABELS[stage as ImmersionStatus]}
                </div>
                <div className="mt-1 text-xl font-semibold tabular text-cmd-text">
                  {value}
                </div>
                <ProgressBar
                  className="mt-1"
                  value={plans.length ? (value / plans.length) * 100 : 0}
                  tone={stage === "COMPLETED" ? "ok" : "brand"}
                />
              </div>
            );
          })}
        </div>
      </Card>

      {/* Slot board */}
      <Card>
        <CardHeader
          title="Slot Board"
          subtitle={`${slots.length} slots across ${days.length} day(s)`}
        />
        <div className="space-y-4 p-4">
          {days.map((day) => (
            <div key={day}>
              <div className="label-caps mb-1.5">{day}</div>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-6">
                {slots
                  .filter((s) => s.date.toDateString() === day)
                  .map((slot) => {
                    const full = slot.allocated >= slot.capacity;
                    return (
                      <div
                        key={slot.id}
                        className={`rounded-card border px-2.5 py-2 ${
                          full
                            ? "border-status-crit/40 bg-status-crit-soft"
                            : slot.allocated > 0
                              ? "border-status-warn/40 bg-status-warn-soft"
                              : "border-cmd-border bg-cmd-surface-2"
                        }`}
                      >
                        <div className="text-xs font-semibold text-cmd-text">
                          {slot.startTime}–{slot.endTime}
                        </div>
                        <div className="truncate text-[10px] text-cmd-dim">
                          {slot.immersionPointName.replace(
                            "Tunga Immersion Point — ",
                            "",
                          )}
                        </div>
                        <div className="mt-1 text-[11px] tabular text-cmd-muted">
                          {slot.allocated}/{slot.capacity}
                        </div>
                        <ProgressBar
                          className="mt-1"
                          value={pct(slot.allocated, slot.capacity)}
                          tone={full ? "crit" : slot.allocated ? "warn" : "ok"}
                        />
                      </div>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Plans */}
      <Card>
        <CardHeader title="Registered Immersions" />
        {plans.length ? (
          <Table>
            <thead>
              <tr>
                <Th>Code</Th>
                <Th>Pandal</Th>
                <Th>Date</Th>
                <Th>Vehicle</Th>
                <Th>Persons</Th>
                <Th>Slot</Th>
                <Th>Route</Th>
                <Th>Status</Th>
                <Th>Escort</Th>
              </tr>
            </thead>
            <tbody>
              {plans.map((plan) => (
                <Tr key={plan.id}>
                  <Td>
                    <Link
                      href={`/immersion/${plan.id}`}
                      className="code-id text-brand hover:underline"
                    >
                      {plan.immersionCode}
                    </Link>
                  </Td>
                  <Td className="max-w-56">
                    <Link
                      href={`/pandals/${plan.pandal.id}`}
                      className="truncate text-cmd-text hover:text-brand"
                    >
                      {plan.pandal.name}
                    </Link>
                    <div className="text-[11px] text-cmd-dim">
                      {plan.pandal.location?.ward}
                    </div>
                  </Td>
                  <Td className="whitespace-nowrap text-cmd-muted">
                    {formatDate(plan.requestedDate)}
                  </Td>
                  <Td className="text-cmd-muted">
                    <div>{VEHICLE_TYPE_LABELS[plan.vehicleType] ?? plan.vehicleType}</div>
                    <div className="text-[11px] text-cmd-dim">
                      {plan.vehicleNumber ?? "—"}
                    </div>
                  </Td>
                  <Td className="tabular text-cmd-muted">{plan.personCount}</Td>
                  <Td className="text-[11px] text-cmd-muted">
                    {plan.slot
                      ? `${plan.slot.startTime}–${plan.slot.endTime}`
                      : <span className="text-status-warn">Not allocated</span>}
                  </Td>
                  <Td className="text-[11px] text-cmd-muted">
                    {plan.routeDistanceKm
                      ? `${plan.routeDistanceKm} km`
                      : <span className="text-cmd-dim">—</span>}
                  </Td>
                  <Td><ImmersionStatusBadge status={plan.status} /></Td>
                  <Td>
                    {plan.escortRequired ? (
                      <Badge tone="warn">Required</Badge>
                    ) : (
                      <span className="text-[11px] text-cmd-dim">No</span>
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState title="No immersion has been registered yet" />
        )}
      </Card>
    </div>
  );
}
