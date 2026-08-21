import { Router } from "express";
import { asyncHandler } from "../middleware/error.js";
import { requireAuth, requireCapability } from "../middleware/auth.js";
import { getAuditLog, getUsersBoard } from "../services/directory.js";
import { runSlaSweep } from "../services/complaints.js";
import { expireLapsedPermissions } from "../services/pandal-lifecycle.js";

const router = Router();

router.get(
  "/users",
  requireCapability("MANAGE_USERS"),
  asyncHandler(async (_req, res) => {
    res.json({ ok: true, data: await getUsersBoard() });
  }),
);

router.get(
  "/audit-logs",
  requireCapability("VIEW_AUDIT_LOG"),
  asyncHandler(async (req, res) => {
    const q = req.query as Record<string, string | undefined>;
    res.json({
      ok: true,
      data: await getAuditLog({
        action: q.action,
        actorId: q.actor,
        department: q.department,
        pandalId: q.pandal,
        from: q.from,
        to: q.to,
        page: Number(q.page ?? 1) || 1,
      }),
    });
  }),
);

/**
 * Scheduled housekeeping: SLA breaches, escalations and lapsed permissions. In
 * production this is a cron target; the command centre can also trigger it so
 * escalation is demonstrable without a worker process.
 */
router.post(
  "/sla/sweep",
  requireAuth,
  asyncHandler(async (_req, res) => {
    const [sla, expired] = await Promise.all([runSlaSweep(), expireLapsedPermissions()]);
    res.json({ ok: true, data: { ...sla, permissionsExpired: expired } });
  }),
);

export default router;
