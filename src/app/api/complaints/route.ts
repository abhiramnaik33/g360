import { ok, readJson, withApi } from "@/lib/api";
import { requireApiCapability } from "@/lib/auth/rbac";
import { createComplaint } from "@/lib/services/complaints";
import { officerComplaintSchema } from "@/lib/validation/complaint";
import type { ComplaintCategory, Priority } from "@/lib/constants/domain";

/** Officer-raised complaint (control room call, field observation). */
export const POST = withApi(async (request: Request) => {
  const user = await requireApiCapability("RESPOND_COMPLAINT");
  const body = officerComplaintSchema.parse(await readJson(request));

  const complaint = await createComplaint(
    {
      pandalId: body.pandalId ?? null,
      category: body.category as ComplaintCategory,
      description: body.description,
      priority: body.priority as Priority | undefined,
      source: "OFFICER",
      citizenName: user.name,
      isAnonymous: false,
      latitude: body.latitude ?? null,
      longitude: body.longitude ?? null,
      address: body.address ?? null,
    },
    user,
  );

  return ok({ id: complaint.id, complaintCode: complaint.complaintCode }, 201);
});
