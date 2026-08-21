import { Router } from "express";
import rateLimit from "express-rate-limit";
import { Pandal } from "../models/index.js";
import { HttpError } from "../lib/errors.js";
import { asyncHandler } from "../middleware/error.js";
import {
  citizenReportSchema,
  feedbackSchema,
  hostRegistrationSchema,
} from "../lib/validation.js";
import { registerHost, listCitiesWithPandals, listPandalsForVisitors } from "../services/host.js";
import { createComplaint, getComplaintForCitizen } from "../services/complaints.js";
import { getFeedbackSummary, submitFeedback } from "../services/feedback.js";
import { getPublicPandal } from "../services/public-pandal.js";
import { findHelpNearby } from "../services/help.js";
import { verifyVehiclePass } from "../services/immersion-pass.js";
import { registerScan } from "../services/qr.js";
import { saveDataUrl } from "../services/uploads.js";
import type { ComplaintCategory } from "../lib/constants.js";

/**
 * The citizen-facing surface. Nothing here needs a session, so every write is
 * rate limited by IP and accepts only the narrow shape its form produces.
 */
const router = Router();

const limiter = (max: number, windowSeconds: number, message: string) =>
  rateLimit({
    windowMs: windowSeconds * 1000,
    limit: max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { ok: false, error: message },
  });

// ---- Host registration ----------------------------------------------------

router.post(
  "/host",
  limiter(5, 900, "Too many registrations from this connection. Try again shortly."),
  asyncHandler(async (req, res) => {
    const body = hostRegistrationSchema.parse(req.body);
    res.status(201).json({ ok: true, data: await registerHost(body) });
  }),
);

// ---- Citizen report -------------------------------------------------------

router.post(
  "/report",
  limiter(6, 600, "Too many reports from this connection. Try again shortly."),
  asyncHandler(async (req, res) => {
    const body = citizenReportSchema.parse(req.body);

    const pandal = await Pandal.findOne({ pandalCode: body.pandalCode }).select("_id").lean();
    if (!pandal) throw new HttpError("Pandal not found", 404);

    const evidence = body.photo
      ? [
          {
            ...(await saveDataUrl(body.photo.dataUrl, "complaints")),
            caption: body.photo.dataUrl.startsWith("data:video/")
              ? "Video submitted by the citizen"
              : "Photograph submitted by the citizen",
          },
        ]
      : [];

    const complaint = await createComplaint({
      pandalId: String(pandal._id),
      category: body.category as ComplaintCategory,
      description: body.description,
      source: "QR",
      citizenName: body.citizenName || null,
      citizenPhone: body.citizenPhone || null,
      isAnonymous: body.isAnonymous || !body.citizenPhone,
      latitude: body.latitude ?? null,
      longitude: body.longitude ?? null,
      evidence,
      missingPerson: body.missingPerson ?? null,
    });

    res.status(201).json({
      ok: true,
      data: {
        complaintCode: complaint.complaintCode,
        trackingToken: complaint.trackingToken,
        slaMinutes: complaint.slaMinutes,
        priority: complaint.priority,
      },
    });
  }),
);

// ---- Find help ------------------------------------------------------------

/**
 * Section 13. Public by design: someone looking for the nearest toilet or
 * police picket in a crowd should not meet a login. Coordinates are read from
 * the query and never stored.
 */
router.get(
  "/help",
  limiter(60, 300, "Too many lookups from this connection. Try again shortly."),
  asyncHandler(async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    res.json({
      ok: true,
      data: await findHelpNearby({
        latitude: Number.isFinite(lat) ? lat : null,
        longitude: Number.isFinite(lng) ? lng : null,
      }),
    });
  }),
);

// ---- Immersion vehicle pass ----------------------------------------------

/**
 * Section 14. Scanned at a checkpoint, so it must open without a login: the
 * constable waving down a lorry cannot be made to sign in first. The token in
 * the QR is what authorises the read, and a guessed pass code returns nothing.
 */
router.get(
  "/immersion-pass/:passCode",
  limiter(60, 300, "Too many scans from this connection. Try again shortly."),
  asyncHandler(async (req, res) => {
    const token = String(req.query.k ?? "");
    res.json({
      ok: true,
      data: await verifyVehiclePass(String(req.params.passCode), token),
    });
  }),
);

// ---- Visitor feedback -----------------------------------------------------

router.post(
  "/feedback",
  limiter(10, 600, "Too much feedback from this connection. Try again shortly."),
  asyncHandler(async (req, res) => {
    const body = feedbackSchema.parse(req.body);
    const feedback = await submitFeedback(body);
    res.status(201).json({ ok: true, data: { id: String(feedback._id), rating: feedback.rating } });
  }),
);

// ---- Read-only citizen surfaces ------------------------------------------

/** The QR landing page: verification status plus nearby help points. */
router.get(
  "/pandal/:pandalCode",
  asyncHandler(async (req, res) => {
    const token = typeof req.query.k === "string" ? req.query.k : undefined;
    const pandal = await getPublicPandal(String(req.params.pandalCode), token);
    if (!pandal) throw new HttpError("Pandal not found", 404);

    // Fire-and-forget: a scan counter must never fail the page.
    void registerScan(pandal.id);

    const feedback = await getFeedbackSummary(pandal.id);
    res.json({ ok: true, data: { pandal, feedback } });
  }),
);

/** Complaint tracking by code or token — no account, no personal data echoed. */
router.get(
  "/track/:token",
  asyncHandler(async (req, res) => {
    const complaint = await getComplaintForCitizen(String(req.params.token));
    if (!complaint) throw new HttpError("No complaint matches that reference", 404);
    res.json({ ok: true, data: complaint });
  }),
);

/** The public pandal directory used by the landing page. */
router.get(
  "/pandals",
  asyncHandler(async (req, res) => {
    const city = typeof req.query.city === "string" ? req.query.city : undefined;
    const query = typeof req.query.q === "string" ? req.query.q : undefined;
    const [pandals, cities] = await Promise.all([
      listPandalsForVisitors(city, query),
      listCitiesWithPandals(),
    ]);
    res.json({ ok: true, data: { pandals, cities } });
  }),
);

export default router;
