import { z } from "zod";
import { ok, readJson, withApi } from "@/lib/api";
import { requireApiSession } from "@/lib/auth/rbac";
import { registerImmersion } from "@/lib/services/immersion";

const schema = z.object({
  pandalId: z.string().uuid(),
  requestedDate: z.string().min(4),
  vehicleType: z.enum(["HAND_CART", "TEMPO", "TRUCK", "TRACTOR", "CRANE"]),
  vehicleNumber: z.string().trim().max(20).nullable().optional(),
  driverName: z.string().trim().max(120).nullable().optional(),
  driverPhone: z.string().trim().max(20).nullable().optional(),
  personCount: z.number().int().min(1).max(500),
});

export const POST = withApi(async (request: Request) => {
  const user = await requireApiSession();
  const body = schema.parse(await readJson(request));
  const plan = await registerImmersion(user, body);
  return ok({ id: plan.id, immersionCode: plan.immersionCode }, 201);
});
