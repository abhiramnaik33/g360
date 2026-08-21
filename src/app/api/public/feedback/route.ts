import { fail, ok, readJson, withApi } from "@/lib/api";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { feedbackSchema } from "@/lib/validation/host";
import { submitFeedback } from "@/lib/services/feedback";

/** Public visitor feedback, left after scanning a pandal's QR code. */
export const POST = withApi(async (request: Request) => {
  const limit = rateLimit(clientKey(request, "feedback"), 10, 600);
  if (!limit.allowed) {
    return fail(
      `Too much feedback from this connection. Try again in ${limit.retryAfterSeconds}s.`,
      429,
    );
  }

  const body = feedbackSchema.parse(await readJson(request));
  const feedback = await submitFeedback(body);
  return ok({ id: feedback.id, rating: feedback.rating }, 201);
});
