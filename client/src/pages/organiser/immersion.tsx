import { OrganiserImmersionForm } from "@/components/forms/immersion-form";
import { ImmersionStatusBadge } from "@/components/command/status";
import {
  Card,
  CardBody,
  CardHeader,
  DataList,
  EmptyState,
  PageHeader,
} from "@/components/ui";
import { PageError, PageLoading } from "@/components/page-state";
import { useApi, useTitle } from "@/lib/hooks";
import { VEHICLE_TYPE_LABELS } from "@/lib/constants";
import { formatDate } from "@/lib/utils";
import type { ImmersionPlan, ImmersionSlot, Pandal } from "@/lib/types";

type MyImmersion = {
  plans: ImmersionPlan[];
  slots: ImmersionSlot[];
  pandals: Array<Pick<Pandal, "id" | "name" | "pandalCode" | "status">>;
};

export default function OrganiserImmersionPage() {
  useTitle("Immersion");
  const { data, loading, error, reload } = useApi<MyImmersion>("/immersion/mine");

  if (loading) return <PageLoading />;
  if (error || !data) {
    return <PageError message={error ?? "Immersion unavailable"} onRetry={reload} />;
  }

  const { pandals, plans } = data;
  const defaultDate = new Date(Date.now() + 4 * 86_400_000).toISOString().slice(0, 10);
  const planFor = (pandalId: string) =>
    plans.find((p) => (p.pandal?.id ?? String(p.pandal)) === pandalId) ?? null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Immersion Registration"
        subtitle="Declare your vehicle and preferred date; the traffic unit allocates the slot and route"
      />

      {pandals.length ? (
        pandals.map((pandal) => {
          const plan = planFor(pandal.id);
          return (
            <Card key={pandal.id}>
              <CardHeader
                title={pandal.name}
                subtitle={pandal.pandalCode}
                action={plan ? <ImmersionStatusBadge status={plan.status} /> : null}
              />
              <CardBody className="space-y-4">
                {plan ? (
                  <DataList
                    columns={3}
                    items={[
                      { label: "Immersion ID", value: plan.immersionCode },
                      { label: "Requested Date", value: formatDate(plan.requestedDate) },
                      {
                        label: "Allocated Slot",
                        value: plan.slot
                          ? `${plan.slot.startTime}–${plan.slot.endTime} · ${plan.slot.immersionPointName}`
                          : "Awaiting allocation",
                      },
                      {
                        label: "Vehicle",
                        value: VEHICLE_TYPE_LABELS[plan.vehicleType ?? ""] ?? plan.vehicleType,
                      },
                      { label: "Holding Area", value: plan.holdingAreaName ?? "Not assigned" },
                      { label: "Police Status", value: plan.policeStatus },
                    ]}
                  />
                ) : null}

                <OrganiserImmersionForm
                  pandalId={pandal.id}
                  defaultDate={defaultDate}
                  existing={
                    plan
                      ? {
                          requestedDate: plan.requestedDate
                            ? new Date(plan.requestedDate).toISOString().slice(0, 10)
                            : defaultDate,
                          vehicleType: plan.vehicleType ?? "TEMPO",
                          vehicleNumber: plan.vehicleNumber ?? "",
                          driverName: plan.driverName ?? "",
                          driverPhone: plan.driverPhone ?? "",
                          personCount: String(plan.personCount),
                        }
                      : null
                  }
                />
              </CardBody>
            </Card>
          );
        })
      ) : (
        <EmptyState
          title="No approved pandal yet"
          message="Immersion can be registered once your pandal permission is approved."
        />
      )}
    </div>
  );
}
