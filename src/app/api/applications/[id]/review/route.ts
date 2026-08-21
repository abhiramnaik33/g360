import { ok, withApi } from "@/lib/api";
import { requireApiCapability } from "@/lib/auth/rbac";
import { startReview } from "@/lib/services/applications";

export const POST = withApi(async (
  _request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  const { id } = await context.params;
  const user = await requireApiCapability("REVIEW_APPLICATION");
  return ok(await startReview(id, user));
});
