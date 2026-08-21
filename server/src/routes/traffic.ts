import { Router } from "express";
import { asyncHandler } from "../middleware/error.js";
import { requireCapability } from "../middleware/auth.js";
import { createTrafficPlan, getTrafficBoard, updateTrafficPlan } from "../services/traffic.js";
import { getMapPayload } from "../services/map.js";
import { trafficPlanSchema, trafficUpdateSchema } from "../lib/validation.js";

const router = Router();

router.get(
  "/",
  requireCapability("VIEW_TRAFFIC"),
  asyncHandler(async (req, res) => {
    const [board, mapData] = await Promise.all([getTrafficBoard(), getMapPayload(req.user!)]);
    res.json({ ok: true, data: { ...board, mapData } });
  }),
);

router.post(
  "/",
  requireCapability("MANAGE_TRAFFIC"),
  asyncHandler(async (req, res) => {
    const body = trafficPlanSchema.parse(req.body);
    const plan = await createTrafficPlan(req.user!, body);
    res.status(201).json({ ok: true, data: { id: String(plan._id) } });
  }),
);

router.patch(
  "/:id",
  requireCapability("MANAGE_TRAFFIC"),
  asyncHandler(async (req, res) => {
    const body = trafficUpdateSchema.parse(req.body);
    const plan = await updateTrafficPlan(String(req.params.id), req.user!, body);
    res.json({ ok: true, data: { id: String(plan._id), status: plan.status } });
  }),
);

export default router;
