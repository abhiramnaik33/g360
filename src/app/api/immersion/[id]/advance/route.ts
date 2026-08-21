import { z } from "zod";
import { ok, readJson, withApi } from "@/lib/api";
import { requireApiCapability } from "@/lib/auth/rbac";
import { advanceImmersion } from "@/lib/services/immersion";

const schema = z.object({
  stage: z.enum(["VERIFIED", "IN_PROGRESS", "COMPLETED", "CANCELLED"]),
  remarks: z.string().trim().max(1000).optional(),
});

export const POST = withApi(async (
  request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  const { id } = await context.params;
  const user = await requireApiCapability("MANAGE_IMMERSION");
  const body = schema.parse(await readJson(request));
  return ok(await advanceImmersion(id, body.stage, user, body.remarks));
});
