import { ok, withApi } from "@/lib/api";
import { requireApiCapability } from "@/lib/auth/rbac";
import { reinstatePandal } from "@/lib/services/pandal-lifecycle";

export const POST = withApi(async (
  _request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  const { id } = await context.params;
  const user = await requireApiCapability("ACTIVATE_PANDAL");
  const result = await reinstatePandal(id, user);
  return ok(result);
});
