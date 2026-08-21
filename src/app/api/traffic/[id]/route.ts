import { z } from "zod";
import { prisma } from "@/lib/db";
import { ok, readJson, withApi } from "@/lib/api";
import { requireApiCapability } from "@/lib/auth/rbac";
import { recordAudit } from "@/lib/services/audit";
import { AUDIT_ACTIONS } from "@/lib/constants/domain";

const schema = z.object({
  status: z.enum(["PLANNED", "ACTIVE", "LIFTED"]),
});

export const PATCH = withApi(async (
  request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  const { id } = await context.params;
  const user = await requireApiCapability("MANAGE_TRAFFIC");
  const body = schema.parse(await readJson(request));

  const plan = await prisma.trafficPlan.update({
    where: { id },
    data: {
      status: body.status,
      activeTo: body.status === "LIFTED" ? new Date() : null,
    },
  });

  await recordAudit({
    action: AUDIT_ACTIONS.TRAFFIC_PLAN_UPDATED,
    entityType: "TrafficPlan",
    entityId: id,
    pandalId: plan.pandalId,
    summary: `${plan.title} set to ${body.status}`,
    actor: user,
  });

  return ok({ id: plan.id, status: plan.status });
});
