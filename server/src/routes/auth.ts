import { Router } from "express";
import { Department, PoliceStation, User } from "../models/index.js";
import { asyncHandler } from "../middleware/error.js";
import { requireAuth } from "../middleware/auth.js";
import {
  cookieOptions,
  SESSION_COOKIE,
  signSession,
  verifyPassword,
  type SessionUser,
} from "../lib/auth.js";
import { loginSchema } from "../lib/validation.js";
import { recordAudit } from "../services/audit.js";
import { AUDIT_ACTIONS, ROLES, type Role } from "../lib/constants.js";

const router = Router();

/** A hash that cannot match, so an unknown email costs the same as a wrong password. */
const DECOY_HASH = "$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinv";

export function homeFor(role: string): string {
  if (role === ROLES.ORGANISER) return "/organiser";
  if (role === ROLES.BEAT_OFFICER) return "/officer";
  return "/dashboard";
}

router.post(
  "/login",
  asyncHandler(async (req, res) => {
    const body = loginSchema.parse(req.body);

    // passwordHash is `select: false` on the schema, so it is asked for explicitly.
    const user = await User.findOne({ email: body.email }).select("+passwordHash");

    // Same message and comparable timing for unknown user and wrong password, so
    // the endpoint cannot be used to enumerate accounts.
    const passwordOk = user
      ? await verifyPassword(body.password, user.passwordHash!)
      : await verifyPassword(body.password, DECOY_HASH);

    if (!user || !passwordOk || !user.isActive) {
      return res.status(401).json({ ok: false, error: "Invalid email or password" });
    }

    const [department, station] = await Promise.all([
      user.department ? Department.findById(user.department).select("code").lean() : null,
      user.policeStation ? PoliceStation.findById(user.policeStation).select("name").lean() : null,
    ]);

    const session: SessionUser = {
      id: String(user._id),
      email: user.email!,
      name: user.name!,
      role: user.role as Role,
      departmentCode: department?.code ?? null,
      policeStationId: user.policeStation ? String(user.policeStation) : null,
      policeStationName: station?.name ?? null,
      badgeNumber: user.badgeNumber ?? null,
      rank: user.rank ?? null,
      beat: user.beat ?? null,
    };

    res.cookie(SESSION_COOKIE, signSession(session), cookieOptions);

    user.lastLoginAt = new Date();
    await user.save();

    await recordAudit({
      action: AUDIT_ACTIONS.USER_LOGIN,
      entityType: "User",
      entityId: session.id,
      summary: `${user.name} signed in`,
      actor: session,
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });

    res.json({ ok: true, data: { user: session, redirectTo: homeFor(session.role) } });
  }),
);

router.post("/logout", (req, res) => {
  res.clearCookie(SESSION_COOKIE, { ...cookieOptions, maxAge: undefined });
  res.json({ ok: true, data: { signedOut: true } });
});

/** The client calls this on boot to rehydrate the session. */
router.get("/me", (req, res) => {
  res.json({ ok: true, data: { user: req.user ?? null } });
});

router.get(
  "/notifications",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { listNotifications } = await import("../services/directory.js");
    res.json({ ok: true, data: await listNotifications(req.user!.id, req.user!.role) });
  }),
);

export default router;
