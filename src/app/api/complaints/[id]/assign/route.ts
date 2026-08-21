import { ok, readJson, withApi } from "@/lib/api";
import { requireApiCapability } from "@/lib/auth/rbac";
import { assignComplaint } from "@/lib/services/complaints";
import { assignComplaintSchema } from "@/lib/validation/complaint";

export const POST = withApi(async (
  request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  const { id } = await context.params;
  const user = await requireApiCapability("ASSIGN_COMPLAINT");
  const body = assignComplaintSchema.parse(await readJson(request));
  return ok(await assignComplaint(id, body.assignedToUserId, user, body.note));
});
