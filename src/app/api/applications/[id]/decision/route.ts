import { ok, readJson, withApi, HttpError } from "@/lib/api";
import { requireApiCapability } from "@/lib/auth/rbac";
import { hostDecisionSchema } from "@/lib/validation/host";
import { approveHostRequest, denyHostRequest } from "@/lib/services/host-decision";

/** The police portal's single decision on a whole host request. */
export const POST = withApi(async (
  request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  const { id } = await context.params;
  const user = await requireApiCapability("ACTIVATE_PANDAL");
  const body = hostDecisionSchema.parse(await readJson(request));

  if (body.decision === "APPROVE") {
    return ok(await approveHostRequest(id, user, body.remarks));
  }
  if (!body.remarks?.trim()) {
    throw new HttpError("A reason is required to deny a request", 422);
  }
  return ok(await denyHostRequest(id, user, body.remarks));
});
