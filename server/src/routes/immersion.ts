import { Router } from "express";
import { HttpError } from "../lib/errors.js";
import { asyncHandler } from "../middleware/error.js";
import { requireAuth, requireCapability } from "../middleware/auth.js";
import {
  advanceImmersion,
  allocateSlot,
  archiveAfterImmersion,
  assignRoute,
  registerImmersion,
} from "../services/immersion.js";
import { getImmersionBoard, getImmersionDetail, getMyImmersion } from "../services/queues.js";
import { issueVehiclePass, recordPassScan } from "../services/immersion-pass.js";
import {
  immersionAdvanceSchema,
  immersionRegisterSchema,
  immersionRouteSchema,
  immersionSlotSchema,
} from "../lib/validation.js";

const router = Router();

/**
 * Section 14 vehicle pass.
 *
 * Issuing needs the immersion capability. Scanning deliberately does not: the
 * officer standing at a checkpoint at midnight is a beat officer, and gating
 * the scan behind the immersion desk's permission would mean the pass could
 * not be checked by the person actually checking it.
 */
router.post(
  "/:id/pass",
  requireCapability("MANAGE_IMMERSION"),
  asyncHandler(async (req, res) => {
    const plan = await issueVehiclePass(String(req.params.id), req.user!);
    res.json({
      ok: true,
      data: {
        passCode: plan.passCode,
        passQrDataUrl: plan.passQrDataUrl,
        passIssuedAt: plan.passIssuedAt,
        passVersion: plan.passVersion,
      },
    });
  }),
);

router.post(
  "/pass/:passCode/scan",
  requireAuth,
  asyncHandler(async (req, res) => {
    const checkpoint = String(req.body?.checkpoint ?? "").trim();
    if (!checkpoint) throw new HttpError("Name the checkpoint", 400);

    const plan = await recordPassScan(
      String(req.params.passCode),
      {
        checkpoint: checkpoint.slice(0, 120),
        latitude: Number.isFinite(Number(req.body?.latitude)) ? Number(req.body.latitude) : null,
        longitude: Number.isFinite(Number(req.body?.longitude)) ? Number(req.body.longitude) : null,
      },
      req.user!,
    );
    res.json({ ok: true, data: { scans: plan.passScans.length } });
  }),
);

router.get(
  "/",
  requireCapability("MANAGE_IMMERSION"),
  asyncHandler(async (_req, res) => {
    res.json({ ok: true, data: await getImmersionBoard() });
  }),
);

/** The organiser's own registration — declared before /:id so it is reachable. */
router.get(
  "/mine",
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({ ok: true, data: await getMyImmersion(req.user!) });
  }),
);

router.get(
  "/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    const detail = await getImmersionDetail(String(req.params.id));
    if (!detail) throw new HttpError("Immersion plan not found", 404);
    res.json({ ok: true, data: detail });
  }),
);

router.post(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = immersionRegisterSchema.parse(req.body);
    const plan = await registerImmersion(req.user!, body);
    res.status(201).json({
      ok: true,
      data: { id: String(plan._id), immersionCode: plan.immersionCode },
    });
  }),
);

router.post(
  "/:id/slot",
  requireCapability("MANAGE_IMMERSION"),
  asyncHandler(async (req, res) => {
    const body = immersionSlotSchema.parse(req.body);
    res.json({ ok: true, data: await allocateSlot(String(req.params.id), body.slotId, req.user!) });
  }),
);

router.post(
  "/:id/route-assign",
  requireCapability("MANAGE_IMMERSION"),
  asyncHandler(async (req, res) => {
    const body = immersionRouteSchema.parse(req.body);
    res.json({ ok: true, data: await assignRoute(String(req.params.id), body, req.user!) });
  }),
);

router.post(
  "/:id/advance",
  requireCapability("MANAGE_IMMERSION"),
  asyncHandler(async (req, res) => {
    const body = immersionAdvanceSchema.parse(req.body);
    res.json({
      ok: true,
      data: await advanceImmersion(String(req.params.id), body.stage, req.user!, body.remarks),
    });
  }),
);

router.post(
  "/:id/archive",
  requireCapability("MANAGE_IMMERSION"),
  asyncHandler(async (req, res) => {
    res.json({ ok: true, data: await archiveAfterImmersion(String(req.params.id), req.user!) });
  }),
);

export default router;
