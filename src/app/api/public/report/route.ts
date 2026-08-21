import { prisma } from "@/lib/db";
import { fail, ok, readJson, withApi, HttpError } from "@/lib/api";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { citizenReportSchema } from "@/lib/validation/complaint";
import { createComplaint } from "@/lib/services/complaints";
import { saveDataUrl } from "@/lib/services/uploads";
import { requestMeta } from "@/lib/services/audit";
import type { ComplaintCategory } from "@/lib/constants/domain";

/**
 * Public citizen reporting endpoint — no account required, so it is rate
 * limited and accepts only the narrow shape the citizen form produces.
 */
export const POST = withApi(async (request: Request) => {
  const limit = rateLimit(clientKey(request, "report"), 6, 600);
  if (!limit.allowed) {
    return fail(
      `Too many reports from this connection. Try again in ${limit.retryAfterSeconds}s.`,
      429,
    );
  }

  const body = citizenReportSchema.parse(await readJson(request));

  const pandal = await prisma.pandal.findUnique({
    where: { pandalCode: body.pandalCode },
    select: { id: true },
  });
  if (!pandal) throw new HttpError("Pandal not found", 404);

  const evidence = body.photo
    ? [
        {
          ...(await saveDataUrl(body.photo.dataUrl, "complaints")),
          caption: "Photograph submitted by the citizen",
        },
      ]
    : [];

  const complaint = await createComplaint({
    pandalId: pandal.id,
    category: body.category as ComplaintCategory,
    description: body.description,
    source: "QR",
    citizenName: body.citizenName || null,
    citizenPhone: body.citizenPhone || null,
    isAnonymous: body.isAnonymous || !body.citizenPhone,
    latitude: body.latitude ?? null,
    longitude: body.longitude ?? null,
    evidence,
  });

  void requestMeta(request);

  return ok(
    {
      complaintCode: complaint.complaintCode,
      trackingToken: complaint.citizenTrackingToken,
      slaMinutes: complaint.slaMinutes,
      priority: complaint.priority,
    },
    201,
  );
});
