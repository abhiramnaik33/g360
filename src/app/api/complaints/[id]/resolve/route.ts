import { ok, readJson, withApi } from "@/lib/api";
import { requireApiCapability } from "@/lib/auth/rbac";
import { resolveComplaint } from "@/lib/services/complaints";
import { resolveComplaintSchema } from "@/lib/validation/complaint";

export const POST = withApi(async (
  request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  const { id } = await context.params;
  const user = await requireApiCapability("RESPOND_COMPLAINT");
  const body = resolveComplaintSchema.parse(await readJson(request));
  return ok(await resolveComplaint(id, body, user));
});
