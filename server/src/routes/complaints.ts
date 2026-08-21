import { Router } from "express";
import { HttpError } from "../lib/errors.js";
import { asyncHandler } from "../middleware/error.js";
import { requireCapability } from "../middleware/auth.js";
import {
  acknowledgeComplaint,
  addComplaintEvidence,
  assignComplaint,
  closeComplaint,
  createComplaint,
  escalateComplaint,
  resolveComplaint,
  startResponding,
} from "../services/complaints.js";
import { getComplaintDetail, getComplaintsBoard } from "../services/queues.js";
import { saveDataUrl } from "../services/uploads.js";
import {
  assignComplaintSchema,
  closeComplaintSchema,
  complaintEvidenceSchema,
  escalateComplaintSchema,
  officerComplaintSchema,
  resolveComplaintSchema,
} from "../lib/validation.js";
import type { ComplaintCategory, Priority } from "../lib/constants.js";

const router = Router();

router.get(
  "/",
  requireCapability("VIEW_COMPLAINTS"),
  asyncHandler(async (req, res) => {
    const q = req.query as Record<string, string | undefined>;
    const board = await getComplaintsBoard(req.user!, {
      status: q.status,
      priority: q.priority,
      category: q.category,
      overdue: q.overdue === "1",
      pandalId: q.pandal,
    });
    res.json({ ok: true, data: board });
  }),
);

router.get(
  "/:id",
  requireCapability("VIEW_COMPLAINTS"),
  asyncHandler(async (req, res) => {
    const detail = await getComplaintDetail(String(req.params.id), req.user!);
    if (!detail) throw new HttpError("Complaint not found", 404);
    res.json({ ok: true, data: detail });
  }),
);

/** Officer-raised complaint (control room call, field observation). */
router.post(
  "/",
  requireCapability("RESPOND_COMPLAINT"),
  asyncHandler(async (req, res) => {
    const body = officerComplaintSchema.parse(req.body);
    const complaint = await createComplaint(
      {
        pandalId: body.pandalId ?? null,
        category: body.category as ComplaintCategory,
        description: body.description,
        priority: body.priority as Priority | undefined,
        source: "OFFICER",
        citizenName: req.user!.name,
        isAnonymous: false,
        latitude: body.latitude ?? null,
        longitude: body.longitude ?? null,
        address: body.address ?? null,
      },
      req.user,
    );
    res.status(201).json({
      ok: true,
      data: { id: String(complaint._id), complaintCode: complaint.complaintCode },
    });
  }),
);

router.post(
  "/:id/acknowledge",
  requireCapability("RESPOND_COMPLAINT"),
  asyncHandler(async (req, res) => {
    res.json({ ok: true, data: await acknowledgeComplaint(String(req.params.id), req.user!) });
  }),
);

router.post(
  "/:id/assign",
  requireCapability("ASSIGN_COMPLAINT"),
  asyncHandler(async (req, res) => {
    const body = assignComplaintSchema.parse(req.body);
    res.json({
      ok: true,
      data: await assignComplaint(String(req.params.id), body.assignedToUserId, req.user!, body.note),
    });
  }),
);

router.post(
  "/:id/respond",
  requireCapability("RESPOND_COMPLAINT"),
  asyncHandler(async (req, res) => {
    res.json({ ok: true, data: await startResponding(String(req.params.id), req.user!) });
  }),
);

router.post(
  "/:id/evidence",
  requireCapability("RESPOND_COMPLAINT"),
  asyncHandler(async (req, res) => {
    const body = complaintEvidenceSchema.parse(req.body);

    const stored = [];
    for (const file of body.files) {
      const saved = await saveDataUrl(file.dataUrl, "complaints");
      stored.push({ ...saved, caption: file.caption ?? null });
    }

    res.json({ ok: true, data: await addComplaintEvidence(String(req.params.id), stored, req.user!) });
  }),
);

router.post(
  "/:id/resolve",
  requireCapability("RESPOND_COMPLAINT"),
  asyncHandler(async (req, res) => {
    const body = resolveComplaintSchema.parse(req.body);
    res.json({ ok: true, data: await resolveComplaint(String(req.params.id), body, req.user!) });
  }),
);

router.post(
  "/:id/close",
  requireCapability("CLOSE_COMPLAINT"),
  asyncHandler(async (req, res) => {
    const body = closeComplaintSchema.parse(req.body ?? {});
    res.json({ ok: true, data: await closeComplaint(String(req.params.id), req.user!, body.note) });
  }),
);

router.post(
  "/:id/escalate",
  requireCapability("RESPOND_COMPLAINT"),
  asyncHandler(async (req, res) => {
    const body = escalateComplaintSchema.parse(req.body);
    res.json({ ok: true, data: await escalateComplaint(String(req.params.id), req.user!, body.reason) });
  }),
);

export default router;
