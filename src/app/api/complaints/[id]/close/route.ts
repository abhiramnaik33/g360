import { ok, readJson, withApi } from "@/lib/api";
import { requireApiCapability } from "@/lib/auth/rbac";
import { closeComplaint } from "@/lib/services/complaints";

export const POST = withApi(async (
  request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  const { id } = await context.params;
  const user = await requireApiCapability("CLOSE_COMPLAINT");
  const body = (await readJson(request).catch(() => ({}))) as { note?: string };
  return ok(await closeComplaint(id, user, body?.note));
});
