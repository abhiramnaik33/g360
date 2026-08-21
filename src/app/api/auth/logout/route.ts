import { ok, withApi } from "@/lib/api";
import { clearSessionCookie, getSession } from "@/lib/auth/session";
import { recordAudit, requestMeta } from "@/lib/services/audit";
import { AUDIT_ACTIONS } from "@/lib/constants/domain";

export const POST = withApi(async (request: Request) => {
  const session = await getSession();
  if (session) {
    await recordAudit({
      action: AUDIT_ACTIONS.USER_LOGOUT,
      entityType: "User",
      entityId: session.id,
      summary: `${session.name} signed out`,
      actor: session,
      ...requestMeta(request),
    });
  }
  await clearSessionCookie();
  return ok({ signedOut: true });
});
