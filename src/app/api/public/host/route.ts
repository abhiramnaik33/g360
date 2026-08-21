import { fail, ok, readJson, withApi } from "@/lib/api";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { hostRegistrationSchema } from "@/lib/validation/host";
import { registerHost } from "@/lib/services/host";

/**
 * Public host registration. No session required — this is the front door, so it
 * is rate limited and accepts only the shape the host form produces.
 */
export const POST = withApi(async (request: Request) => {
  const limit = rateLimit(clientKey(request, "host"), 5, 900);
  if (!limit.allowed) {
    return fail(
      `Too many registrations from this connection. Try again in ${limit.retryAfterSeconds}s.`,
      429,
    );
  }

  const body = hostRegistrationSchema.parse(await readJson(request));
  const result = await registerHost(body);
  return ok(result, 201);
});
