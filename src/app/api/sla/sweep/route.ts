import { ok, withApi } from "@/lib/api";
import { requireApiSession } from "@/lib/auth/rbac";
import { runSlaSweep } from "@/lib/services/complaints";
import { expireLapsedPermissions } from "@/lib/services/pandal-lifecycle";

/**
 * Scheduled housekeeping: SLA breaches, escalations and lapsed permissions.
 * In production this would be a cron target; for the MVP the command centre
 * can trigger it so escalation is demonstrable without a worker process.
 */
export const POST = withApi(async () => {
  await requireApiSession();
  const [sla, expired] = await Promise.all([
    runSlaSweep(),
    expireLapsedPermissions(),
  ]);
  return ok({ ...sla, permissionsExpired: expired });
});
