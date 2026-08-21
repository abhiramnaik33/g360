import { Router } from "express";
import { asyncHandler } from "../middleware/error.js";
import { requireCapability } from "../middleware/auth.js";
import { getFieldHome } from "../services/field.js";

/** The beat officer's mobile surface. */
const router = Router();

router.get(
  "/home",
  requireCapability("USE_FIELD_APP"),
  asyncHandler(async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const position =
      Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : undefined;
    res.json({ ok: true, data: await getFieldHome(req.user!, position) });
  }),
);

export default router;
