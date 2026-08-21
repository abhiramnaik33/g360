import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { requireCapability } from "@/lib/auth/rbac";
import { OrganiserImmersionForm } from "@/components/forms/immersion-form";
import { ImmersionStatusBadge } from "@/components/command/status";
import { Card, CardBody, CardHeader, DataList, EmptyState, PageHeader } from "@/components/ui";
import { VEHICLE_TYPE_LABELS } from "@/lib/constants/domain";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Immersion" };
export const dynamic = "force-dynamic";

export default async function OrganiserImmersionPage() {
  const user = await requireCapability("REGISTER_IMMERSION");

  const organisation = await prisma.organisation.findFirst({
    where: { ownerUserId: user.id },
    include: {
      pandals: {
        where: { status: { in: ["APPROVED", "ACTIVE"] } },
        include: { immersionPlan: { include: { slot: true } } },
      },
    },
  });

  const pandals = organisation?.pandals ?? [];
  // Server component: computed once per request as the form's initial value.
  // eslint-disable-next-line react-hooks/purity
  const defaultDate = new Date(Date.now() + 4 * 86_400_000)
    .toISOString()
    .slice(0, 10);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Immersion Registration"
        subtitle="Declare your vehicle and preferred date; the traffic unit allocates the slot and route"
      />

      {pandals.length ? (
        pandals.map((pandal) => (
          <Card key={pandal.id}>
            <CardHeader
              title={pandal.name}
              subtitle={pandal.pandalCode}
              action={
                pandal.immersionPlan ? (
                  <ImmersionStatusBadge status={pandal.immersionPlan.status} />
                ) : null
              }
            />
            <CardBody className="space-y-4">
              {pandal.immersionPlan ? (
                <DataList
                  columns={3}
                  items={[
                    { label: "Immersion ID", value: pandal.immersionPlan.immersionCode },
                    { label: "Requested Date", value: formatDate(pandal.immersionPlan.requestedDate) },
                    {
                      label: "Allocated Slot",
                      value: pandal.immersionPlan.slot
                        ? `${pandal.immersionPlan.slot.startTime}–${pandal.immersionPlan.slot.endTime} · ${pandal.immersionPlan.slot.immersionPointName}`
                        : "Awaiting allocation",
                    },
                    {
                      label: "Vehicle",
                      value:
                        VEHICLE_TYPE_LABELS[pandal.immersionPlan.vehicleType] ??
                        pandal.immersionPlan.vehicleType,
                    },
                    { label: "Holding Area", value: pandal.immersionPlan.holdingAreaName ?? "Not assigned" },
                    { label: "Police Status", value: pandal.immersionPlan.policeStatus },
                  ]}
                />
              ) : null}

              <OrganiserImmersionForm
                pandalId={pandal.id}
                defaultDate={defaultDate}
                existing={
                  pandal.immersionPlan
                    ? {
                        requestedDate: pandal.immersionPlan.requestedDate
                          .toISOString()
                          .slice(0, 10),
                        vehicleType: pandal.immersionPlan.vehicleType,
                        vehicleNumber: pandal.immersionPlan.vehicleNumber ?? "",
                        driverName: pandal.immersionPlan.driverName ?? "",
                        driverPhone: pandal.immersionPlan.driverPhone ?? "",
                        personCount: String(pandal.immersionPlan.personCount),
                      }
                    : null
                }
              />
            </CardBody>
          </Card>
        ))
      ) : (
        <EmptyState
          title="No approved pandal yet"
          message="Immersion can be registered once your pandal permission is approved."
        />
      )}
    </div>
  );
}
