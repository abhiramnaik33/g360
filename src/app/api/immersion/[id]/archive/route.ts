import { ok, withApi } from "@/lib/api";
import { requireApiCapability } from "@/lib/auth/rbac";
import { archiveAfterImmersion } from "@/lib/services/immersion";

export const POST = withApi(async (
  _request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  const { id } = await context.params;
  const user = await requireApiCapability("ARCHIVE_PANDAL");
  return ok(await archiveAfterImmersion(id, user));
});
