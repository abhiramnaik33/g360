import { ok, withApi } from "@/lib/api";
import { requireApiCapability } from "@/lib/auth/rbac";
import { acknowledgeComplaint } from "@/lib/services/complaints";

export const POST = withApi(async (
  _request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  const { id } = await context.params;
  const user = await requireApiCapability("RESPOND_COMPLAINT");
  return ok(await acknowledgeComplaint(id, user));
});
