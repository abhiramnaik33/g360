import { Router } from "express";
import { z } from "zod";
import { HttpError } from "../lib/errors.js";
import { asyncHandler } from "../middleware/error.js";
import { requireAuth, requireCapability } from "../middleware/auth.js";
import {
  getApplication,
  listApplications,
  listMyApplications,
  requestChanges,
  saveDraft,
  startReview,
  submitApplication,
  type ApplicationPayload,
} from "../services/applications.js";
import { approveHostRequest, denyHostRequest, decideDepartmentApproval } from "../services/host-decision.js";
import { sendApplicationMessage } from "../services/messages.js";
import { getApprovalsBoard } from "../services/queues.js";
import {
  applicationReviewSchema,
  approvalDecisionSchema,
  hostDecisionSchema,
  messageSchema,
  objectId,
} from "../lib/validation.js";

const router = Router();

const draftSchema = z.object({
  step: z.number().int().min(1).max(8),
  applicationId: objectId.optional(),
  payload: z.record(z.string(), z.unknown()),
});

// ---- Officer review queue -------------------------------------------------

router.get(
  "/",
  requireCapability("REVIEW_APPLICATION"),
  asyncHandler(async (req, res) => {
    const q = req.query as Record<string, string | undefined>;
    res.json({ ok: true, data: await listApplications(req.user!, { status: q.status, search: q.search }) });
  }),
);

/** The organiser's own applications — mounted before /:id so it is not shadowed. */
router.get(
  "/mine",
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({ ok: true, data: await listMyApplications(req.user!) });
  }),
);

router.get(
  "/approvals",
  requireCapability("REVIEW_APPLICATION"),
  asyncHandler(async (req, res) => {
    const q = req.query as Record<string, string | undefined>;
    res.json({
      ok: true,
      data: await getApprovalsBoard(req.user!, { department: q.department, status: q.status }),
    });
  }),
);

router.get(
  "/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    const application = await getApplication(String(req.params.id), req.user!);
    if (!application) throw new HttpError("Application not found", 404);
    res.json({ ok: true, data: application });
  }),
);

// ---- Organiser drafting ---------------------------------------------------

router.post(
  "/draft",
  requireCapability("SUBMIT_APPLICATION"),
  asyncHandler(async (req, res) => {
    const body = draftSchema.parse(req.body);
    const application = await saveDraft(req.user!, body.payload, body.step, body.applicationId);
    res.json({
      ok: true,
      data: { id: String(application._id), applicationCode: application.applicationCode },
    });
  }),
);

router.post(
  "/:id/submit",
  requireCapability("SUBMIT_APPLICATION"),
  asyncHandler(async (req, res) => {
    // The wizard payload is validated field-by-field on the client; the service
    // rejects anything the database itself will not accept.
    const result = await submitApplication(
      req.user!,
      String(req.params.id),
      req.body as ApplicationPayload,
    );
    res.status(201).json({
      ok: true,
      data: {
        applicationCode: result.application.applicationCode,
        pandalId: String(result.pandal._id),
        pandalCode: result.pandal.pandalCode,
      },
    });
  }),
);

// ---- Officer decisions ----------------------------------------------------

router.post(
  "/:id/review",
  requireCapability("REVIEW_APPLICATION"),
  asyncHandler(async (req, res) => {
    const body = applicationReviewSchema.parse(req.body);
    const application =
      body.action === "START_REVIEW"
        ? await startReview(String(req.params.id), req.user!)
        : await requestChanges(String(req.params.id), req.user!, body.remarks);
    res.json({ ok: true, data: { id: String(application._id), status: application.status } });
  }),
);

/** The police portal's single decision on a whole host request. */
router.post(
  "/:id/decision",
  requireCapability("ACTIVATE_PANDAL"),
  asyncHandler(async (req, res) => {
    const body = hostDecisionSchema.parse(req.body);

    if (body.decision === "APPROVE") {
      return res.json({ ok: true, data: await approveHostRequest(String(req.params.id), req.user!, body.remarks) });
    }
    if (!body.remarks?.trim()) throw new HttpError("A reason is required to deny a request", 422);
    res.json({ ok: true, data: await denyHostRequest(String(req.params.id), req.user!, body.remarks) });
  }),
);

router.post(
  "/:id/messages",
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = messageSchema.parse(req.body);
    res.status(201).json({
      ok: true,
      data: await sendApplicationMessage(String(req.params.id), body.body, req.user!),
    });
  }),
);

// ---- One department's clearance -------------------------------------------

router.post(
  "/approvals/:id/decide",
  requireCapability("DECIDE_DEPARTMENT_APPROVAL"),
  asyncHandler(async (req, res) => {
    const body = approvalDecisionSchema.parse(req.body);
    res.json({
      ok: true,
      data: await decideDepartmentApproval(
        String(req.params.id),
        body.decision,
        { remarks: body.remarks, conditions: body.conditions },
        req.user!,
      ),
    });
  }),
);

export default router;
