import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { asyncHandler } from "../middleware/error.js";
import { answer, assistantConfigured, transcribe } from "../services/assistant.js";

/**
 * The help assistant. Open to citizens, so like the rest of the public surface
 * every route is rate limited by IP and accepts only a narrow body.
 *
 * The limits here are deliberately tighter than elsewhere: the upstream free
 * tier allows 8000 tokens a minute for the whole site, so one impatient visitor
 * must not be able to spend the district's quota.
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

const chatSchema = z.object({
  message: z.string().trim().min(1, "Ask a question first").max(1000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(2000),
      }),
    )
    .max(12)
    .optional(),
});

const speechSchema = z.object({
  audio: z.string().min(32).max(11_000_000),
});

/** Lets the client hide the assistant entirely when no key is configured. */
router.get(
  "/status",
  asyncHandler(async (_req, res) => {
    res.json({ ok: true, data: { available: assistantConfigured() } });
  }),
);

router.post(
  "/chat",
  limiter(12, 300, "You are asking rather quickly. Give it a minute and try again."),
  asyncHandler(async (req, res) => {
    const body = chatSchema.parse(req.body);
    const result = await answer(body.message, body.history ?? []);
    res.json({ ok: true, data: result });
  }),
);

router.post(
  "/speech",
  limiter(8, 300, "Too many recordings from this connection. Try again shortly."),
  asyncHandler(async (req, res) => {
    const body = speechSchema.parse(req.body);
    res.json({ ok: true, data: { text: await transcribe(body.audio) } });
  }),
);

export default router;
