import { Router } from "express";
import { asyncHandler } from "../middleware/error.js";
import { requireAuth, requireCapability } from "../middleware/auth.js";
import { getAttentionList, getCommandKpis, getLiveComplaints } from "../services/dashboard.js";
import { getAnalytics, getRiskInsight } from "../services/analytics.js";
import { getMapPayload } from "../services/map.js";
import { getReferenceData, listAssignableOfficers } from "../services/directory.js";
import { getNavBadges } from "../services/badges.js";

/** Read-only command-centre surfaces: dashboard, analytics, map, lookups. */
const router = Router();

/**
 * Section 18 risk analytics. Separate from /analytics on purpose: the board
 * must render at once, and this waits on an external model.
 */
router.get(
  "/insight",
  requireCapability("VIEW_ANALYTICS"),
  asyncHandler(async (req, res) => {
    res.json({ ok: true, data: await getRiskInsight(req.user!) });
  }),
);

router.get(
  "/dashboard",
  requireCapability("VIEW_COMMAND_CENTRE"),
  asyncHandler(async (req, res) => {
    const [kpis, attention, complaints] = await Promise.all([
      getCommandKpis(req.user!),
      getAttentionList(req.user!),
      getLiveComplaints(req.user!),
    ]);
    res.json({ ok: true, data: { kpis, attention, complaints } });
  }),
);

router.get(
  "/analytics",
  requireCapability("VIEW_ANALYTICS"),
  asyncHandler(async (req, res) => {
    res.json({ ok: true, data: await getAnalytics(req.user!) });
  }),
);

router.get(
  "/map",
  requireCapability("VIEW_ALL_PANDALS"),
  asyncHandler(async (req, res) => {
    res.json({ ok: true, data: await getMapPayload(req.user!) });
  }),
);

/**
 * The two live counters the shells show as nav badges: the officer's open
 * complaint queue and their department's outstanding clearances.
 */
router.get(
  "/nav-badges",
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({ ok: true, data: await getNavBadges(req.user!) });
  }),
);

/** Stations, departments and wards — every form needs these. */
router.get(
  "/reference",
  requireAuth,
  asyncHandler(async (_req, res) => {
    res.json({ ok: true, data: await getReferenceData() });
  }),
);

router.get(
  "/officers",
  requireCapability("ASSIGN_COMPLAINT"),
  asyncHandler(async (req, res) => {
    const stationId =
      typeof req.query.stationId === "string" ? req.query.stationId : req.user!.policeStationId;
    res.json({ ok: true, data: await listAssignableOfficers(stationId) });
  }),
);

export default router;
