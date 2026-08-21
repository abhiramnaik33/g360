import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { HttpError } from "../lib/errors.js";
import { asyncHandler } from "../middleware/error.js";
import { requireCapability } from "../middleware/auth.js";
import {
  feedsForPandal,
  ingestItmsIncident,
  itmsConfigured,
  itmsKeyValid,
  listFeeds,
  recordHeartbeat,
} from "../services/cctv.js";

/**
 * CCTV registry and ITMS ingest, section 18.
 *
 * The ingest endpoints are machine-to-machine: an existing traffic system has
 * no session, so they authenticate with a shared key in a header rather than a
 * cookie. Everything an operator reads still goes through the normal
 * capability check.
 *
 * With ITMS_API_KEY unset the ingest endpoints refuse every request rather
 * than falling open, so an unconfigured deployment cannot be pushed to.
 */
const router = Router();

const ingestLimiter = rateLimit({
  windowMs: 60_000,
  limit: 240,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: "Too many detections. Slow the feed." },
});

function requireItmsKey(
  req: Parameters<typeof asyncHandler>[0] extends never ? never : import("express").Request,
  _res: import("express").Response,
  next: import("express").NextFunction,
) {
  if (!itmsConfigured()) {
    return next(new HttpError("ITMS ingest is not configured on this server", 503));
  }
  const presented = req.header("x-itms-key") ?? undefined;
  if (!itmsKeyValid(presented)) {
    return next(new HttpError("Invalid ITMS key", 401));
  }
  next();
}

const incidentSchema = z.object({
  externalRef: z.string().trim().min(1).max(120),
  type: z.string().trim().min(1).max(60),
  severity: z.string().trim().max(20).optional(),
  description: z.string().trim().max(500).optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  feedCode: z.string().trim().max(60).optional(),
  detectedAt: z.string().trim().max(40).optional(),
});

// ---- Operator-facing reads ------------------------------------------------

router.get(
  "/cctv",
  requireCapability("VIEW_TRAFFIC"),
  asyncHandler(async (req, res) => {
    res.json({
      ok: true,
      data: {
        configured: itmsConfigured(),
        feeds: await listFeeds({
          pandalId: req.query.pandalId ? String(req.query.pandalId) : undefined,
          ward: req.query.ward ? String(req.query.ward) : undefined,
        }),
      },
    });
  }),
);

router.get(
  "/cctv/pandal/:pandalId",
  requireCapability("VIEW_ALL_PANDALS"),
  asyncHandler(async (req, res) => {
    res.json({ ok: true, data: await feedsForPandal(String(req.params.pandalId)) });
  }),
);

// ---- Machine-to-machine ---------------------------------------------------

router.post(
  "/itms/incidents",
  ingestLimiter,
  requireItmsKey,
  asyncHandler(async (req, res) => {
    const body = incidentSchema.parse(req.body);
    const result = await ingestItmsIncident(body);
    res.status(result.created ? 201 : 200).json({ ok: true, data: result });
  }),
);

router.post(
  "/cctv/:feedCode/heartbeat",
  ingestLimiter,
  requireItmsKey,
  asyncHandler(async (req, res) => {
    const status = String(req.body?.status ?? "ONLINE").toUpperCase();
    const feed = await recordHeartbeat(String(req.params.feedCode), status);
    res.json({ ok: true, data: { feedCode: feed.feedCode, status: feed.status } });
  }),
);

export default router;
