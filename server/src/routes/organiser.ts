import { Router } from "express";
import { asyncHandler } from "../middleware/error.js";
import { requireCapability } from "../middleware/auth.js";
import { getApplicationDraft, getOrganiserHome } from "../services/organiser.js";

/** The organiser portal — deliberately narrow: their own pandals and nothing else. */
const router = Router();

router.get(
  "/home",
  requireCapability("USE_ORGANISER_PORTAL"),
  asyncHandler(async (req, res) => {
    res.json({ ok: true, data: await getOrganiserHome(req.user!) });
  }),
);

router.get(
  "/application-draft",
  requireCapability("SUBMIT_APPLICATION"),
  asyncHandler(async (req, res) => {
    res.json({ ok: true, data: await getApplicationDraft(req.user!) });
  }),
);

export default router;
