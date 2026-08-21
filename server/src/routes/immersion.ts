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
import {
  immersionAdvanceSchema,
  immersionRegisterSchema,
  immersionRouteSchema,
  immersionSlotSchema,
} from "../lib/validation.js";

const router = Router();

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
