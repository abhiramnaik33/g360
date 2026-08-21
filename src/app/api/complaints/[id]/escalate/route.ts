import { ok, readJson, withApi, HttpError } from "@/lib/api";
import { requireApiCapability } from "@/lib/auth/rbac";
import { escalateComplaint } from "@/lib/services/complaints";

export const POST = withApi(async (
  request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  const { id } = await context.params;
  const user = await requireApiCapability("ASSIGN_COMPLAINT");
  const body = (await readJson(request)) as { reason?: string };
  if (!body?.reason) throw new HttpError("An escalation reason is required", 422);
  return ok(await escalateComplaint(id, user, body.reason));
});
