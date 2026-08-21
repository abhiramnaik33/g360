import { prisma } from "@/lib/db";
import { fail, ok, readJson, withApi } from "@/lib/api";
import { verifyPassword } from "@/lib/auth/password";
import { setSessionCookie, type SessionUser } from "@/lib/auth/session";
import { loginSchema } from "@/lib/validation/auth";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { recordAudit, requestMeta } from "@/lib/services/audit";
import { AUDIT_ACTIONS, ROLES, type Role } from "@/lib/constants/domain";

export const POST = withApi(async (request: Request) => {
  // Brute-force protection: 10 attempts per IP per 5 minutes.
  const limit = rateLimit(clientKey(request, "login"), 10, 300);
  if (!limit.allowed) {
    return fail(
      `Too many sign-in attempts. Try again in ${limit.retryAfterSeconds}s.`,
      429,
    );
  }

  const body = loginSchema.parse(await readJson(request));

  const user = await prisma.user.findUnique({
    where: { email: body.email },
    include: { department: true, policeStation: true },
  });

  // Same message and comparable timing for unknown user and wrong password, so
  // the endpoint cannot be used to enumerate accounts.
  const passwordOk = user
    ? await verifyPassword(body.password, user.passwordHash)
    : await verifyPassword(body.password, "$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinv");

  if (!user || !passwordOk || !user.isActive) {
    return fail("Invalid email or password", 401);
  }

  const session: SessionUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role as Role,
    departmentCode: user.department?.code ?? null,
    policeStationId: user.policeStationId,
    policeStationName: user.policeStation?.name ?? null,
    badgeNumber: user.badgeNumber,
    rank: user.rank,
    beat: user.beat,
  };

  await setSessionCookie(session);
  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  await recordAudit({
    action: AUDIT_ACTIONS.USER_LOGIN,
    entityType: "User",
    entityId: user.id,
    summary: `${user.name} signed in`,
    actor: session,
    ...requestMeta(request),
  });

  const redirectTo =
    session.role === ROLES.ORGANISER
      ? "/organiser"
      : session.role === ROLES.BEAT_OFFICER
        ? "/officer"
        : "/dashboard";

  return ok({ user: session, redirectTo });
});
