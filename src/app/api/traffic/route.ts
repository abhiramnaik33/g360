import { z } from "zod";
import { prisma } from "@/lib/db";
import { ok, readJson, withApi } from "@/lib/api";
import { requireApiCapability } from "@/lib/auth/rbac";
import { recordAudit } from "@/lib/services/audit";
import { AUDIT_ACTIONS, TRAFFIC_PLAN_TYPES } from "@/lib/constants/domain";

const schema = z.object({
  title: z.string().trim().min(4).max(160),
  type: z.enum(Object.values(TRAFFIC_PLAN_TYPES) as [string, ...string[]]),
  description: z.string().trim().max(1000).optional(),
  ward: z.string().trim().max(80).optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  severity: z.enum(["LOW", "MEDIUM", "HIGH"]).default("MEDIUM"),
  pandalId: z.string().uuid().nullable().optional(),
});

export const POST = withApi(async (request: Request) => {
  const user = await requireApiCapability("MANAGE_TRAFFIC");
  const body = schema.parse(await readJson(request));

  const plan = await prisma.trafficPlan.create({
    data: {
      title: body.title,
      type: body.type,
      description: body.description ?? null,
      ward: body.ward ?? null,
      latitude: body.latitude,
      longitude: body.longitude,
      severity: body.severity,
      status: "ACTIVE",
      activeFrom: new Date(),
      pandalId: body.pandalId ?? null,
      createdByUserId: user.id,
    },
  });

  await recordAudit({
    action: AUDIT_ACTIONS.TRAFFIC_PLAN_CREATED,
    entityType: "TrafficPlan",
    entityId: plan.id,
    pandalId: plan.pandalId,
    summary: `${body.type.replace(/_/g, " ")} created — ${body.title}`,
    actor: user,
  });

  return ok({ id: plan.id }, 201);
});
