import { z } from "zod";
import { ok, readJson, withApi } from "@/lib/api";
import { requireApiCapability } from "@/lib/auth/rbac";
import { assignRoute } from "@/lib/services/immersion";

const schema = z.object({
  holdingAreaName: z.string().trim().min(3).max(160),
  trafficControls: z.string().trim().min(5).max(1000),
  routeDistanceKm: z.number().min(0).max(200).nullable().optional(),
  escortRequired: z.boolean().optional(),
});

export const POST = withApi(async (
  request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  const { id } = await context.params;
  const user = await requireApiCapability("MANAGE_IMMERSION");
  const body = schema.parse(await readJson(request));
  return ok(await assignRoute(id, body, user));
});
