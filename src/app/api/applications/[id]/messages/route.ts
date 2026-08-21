import { ok, readJson, withApi } from "@/lib/api";
import { requireApiSession } from "@/lib/auth/rbac";
import { messageSchema } from "@/lib/validation/host";
import { getApplicationThread, sendApplicationMessage } from "@/lib/services/messages";

export const GET = withApi(async (
  _request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  const { id } = await context.params;
  await requireApiSession();
  return ok(await getApplicationThread(id));
});

export const POST = withApi(async (
  request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  const { id } = await context.params;
  const user = await requireApiSession();
  const body = messageSchema.parse(await readJson(request));
  return ok(await sendApplicationMessage(id, body.body, user));
});
