import { ok, withApi } from "@/lib/api";
import { requireApiCapability } from "@/lib/auth/rbac";
import { recomputePandalRisk } from "@/lib/services/risk";
import { recordAudit } from "@/lib/services/audit";
import { AUDIT_ACTIONS } from "@/lib/constants/domain";

export const POST = withApi(async (
  _request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  const { id } = await context.params;
  const user = await requireApiCapability("VIEW_ALL_PANDALS");

  const result = await recomputePandalRisk(id, "MANUAL_RECOMPUTE", user.id);

  await recordAudit({
    action: AUDIT_ACTIONS.RISK_RECOMPUTED,
    entityType: "Pandal",
    entityId: id,
    pandalId: id,
    summary: `Risk recomputed manually — ${result.score} ${result.level}`,
    actor: user,
    meta: { score: result.score, level: result.level },
  });

  return ok(result);
});
