import { Router } from "express";
import { HttpError } from "../lib/errors.js";
import { asyncHandler } from "../middleware/error.js";
import { requireCapability } from "../middleware/auth.js";
import { getPandal360, getRiskRegister, listPandals } from "../services/pandal.js";
import {
  activatePandal,
  archivePandal,
  reinstatePandal,
  reissueQr,
  suspendPandal,
} from "../services/pandal-lifecycle.js";
import { recomputePandalRisk } from "../services/risk.js";
import { recordAudit } from "../services/audit.js";
import { lifecycleSchema, suspendSchema } from "../lib/validation.js";
import { AUDIT_ACTIONS } from "../lib/constants.js";

const router = Router();

router.get(
  "/",
  requireCapability("VIEW_ALL_PANDALS"),
  asyncHandler(async (req, res) => {
    const q = req.query as Record<string, string | undefined>;
    const pandals = await listPandals(req.user!, {
      status: q.status,
      risk: q.risk,
      ward: q.ward,
      stationId: q.stationId,
      mismatch: q.mismatch === "1",
      search: q.search,
    });
    res.json({ ok: true, data: pandals });
  }),
);

/** Declared before /:id so "risk-register" is not read as an identifier. */
router.get(
  "/risk-register",
  requireCapability("VIEW_ALL_PANDALS"),
  asyncHandler(async (req, res) => {
    res.json({ ok: true, data: await getRiskRegister(req.user!) });
  }),
);

router.get(
  "/:id",
  requireCapability("VIEW_ALL_PANDALS"),
  asyncHandler(async (req, res) => {
    const pandal = await getPandal360(String(req.params.id), req.user!);
    if (!pandal) throw new HttpError("Pandal not found", 404);
    res.json({ ok: true, data: pandal });
  }),
);

router.post(
  "/:id/activate",
  requireCapability("ACTIVATE_PANDAL"),
  asyncHandler(async (req, res) => {
    res.json({ ok: true, data: await activatePandal(String(req.params.id), req.user!) });
  }),
);

router.post(
  "/:id/suspend",
  requireCapability("SUSPEND_PANDAL"),
  asyncHandler(async (req, res) => {
    const body = suspendSchema.parse(req.body);
    res.json({ ok: true, data: await suspendPandal(String(req.params.id), req.user!, body.reason) });
  }),
);

router.post(
  "/:id/reinstate",
  requireCapability("ACTIVATE_PANDAL"),
  asyncHandler(async (req, res) => {
    res.json({ ok: true, data: await reinstatePandal(String(req.params.id), req.user!) });
  }),
);

router.post(
  "/:id/archive",
  requireCapability("ARCHIVE_PANDAL"),
  asyncHandler(async (req, res) => {
    lifecycleSchema.parse(req.body ?? {});
    res.json({ ok: true, data: await archivePandal(String(req.params.id), req.user!) });
  }),
);

router.post(
  "/:id/regenerate-qr",
  requireCapability("ACTIVATE_PANDAL"),
  asyncHandler(async (req, res) => {
    const qr = await reissueQr(String(req.params.id), req.user!);
    res.json({ ok: true, data: { version: qr.version, qrDataUrl: qr.qrDataUrl } });
  }),
);

router.post(
  "/:id/recompute-risk",
  requireCapability("VIEW_ALL_PANDALS"),
  asyncHandler(async (req, res) => {
    const result = await recomputePandalRisk(String(req.params.id), "MANUAL_RECOMPUTE", req.user!.id);

    await recordAudit({
      action: AUDIT_ACTIONS.RISK_RECOMPUTED,
      entityType: "Pandal",
      entityId: String(req.params.id),
      pandalId: String(req.params.id),
      summary: `Risk recomputed manually — ${result.score} ${result.level}`,
      actor: req.user,
      meta: { score: result.score, level: result.level },
    });

    res.json({ ok: true, data: result });
  }),
);

export default router;
