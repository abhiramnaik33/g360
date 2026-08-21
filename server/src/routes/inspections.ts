import { Router } from "express";
import { HttpError } from "../lib/errors.js";
import { asyncHandler } from "../middleware/error.js";
import { requireCapability } from "../middleware/auth.js";
import { completeInspection, startInspection } from "../services/inspections.js";
import { getInspectionDetail, getInspectionsBoard } from "../services/queues.js";
import { completeInspectionSchema, startInspectionSchema } from "../lib/validation.js";
import { CHECKLIST, CHECKLIST_CATEGORIES, INSPECTION_STATUS } from "../lib/constants.js";
import { Inspection } from "../models/index.js";

const router = Router();

router.get(
  "/",
  requireCapability("VIEW_INSPECTIONS"),
  asyncHandler(async (req, res) => {
    res.json({ ok: true, data: await getInspectionsBoard(req.user!) });
  }),
);

/** The checklist definition, so the field form is never hard-coded client-side. */
router.get("/checklist", requireCapability("CONDUCT_INSPECTION"), (_req, res) => {
  res.json({ ok: true, data: { items: CHECKLIST, categories: CHECKLIST_CATEGORIES } });
});

router.get(
  "/:id",
  requireCapability("VIEW_INSPECTIONS"),
  asyncHandler(async (req, res) => {
    const inspection = await getInspectionDetail(String(req.params.id));
    if (!inspection) throw new HttpError("Inspection not found", 404);
    res.json({ ok: true, data: inspection });
  }),
);

/**
 * Opens an inspection for a pandal. Reuses one this officer already has in
 * progress rather than minting a new code every time the form is reopened.
 */
router.post(
  "/",
  requireCapability("CONDUCT_INSPECTION"),
  asyncHandler(async (req, res) => {
    const body = startInspectionSchema.parse(req.body);

    const existing = await Inspection.findOne({
      pandal: body.pandalId,
      officer: req.user!.id,
      status: INSPECTION_STATUS.IN_PROGRESS,
    }).sort({ createdAt: -1 });

    const inspection = existing ?? (await startInspection(body.pandalId, req.user!, body));

    res.status(existing ? 200 : 201).json({
      ok: true,
      data: { id: String(inspection._id), inspectionCode: inspection.inspectionCode },
    });
  }),
);

router.post(
  "/:id/complete",
  requireCapability("CONDUCT_INSPECTION"),
  asyncHandler(async (req, res) => {
    const body = completeInspectionSchema.parse(req.body);
    res.json({ ok: true, data: await completeInspection(String(req.params.id), req.user!, body) });
  }),
);

export default router;
