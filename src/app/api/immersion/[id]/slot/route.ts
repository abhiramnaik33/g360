import { z } from "zod";
import { ok, readJson, withApi } from "@/lib/api";
import { requireApiCapability } from "@/lib/auth/rbac";
import { allocateSlot } from "@/lib/services/immersion";

const schema = z.object({ slotId: z.string().uuid() });

export const POST = withApi(async (
  request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  const { id } = await context.params;
  const user = await requireApiCapability("MANAGE_IMMERSION");
  const body = schema.parse(await readJson(request));
  return ok(await allocateSlot(id, body.slotId, user));
});
