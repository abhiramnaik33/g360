import { z } from "zod";
import { ok, readJson, withApi } from "@/lib/api";
import { requireApiCapability } from "@/lib/auth/rbac";
import { startInspection } from "@/lib/services/inspections";

const schema = z.object({
  pandalId: z.string().uuid(),
  type: z.enum(["ROUTINE", "COMPLAINT_DRIVEN", "PRE_APPROVAL", "SPECIAL"]).optional(),
  complaintId: z.string().uuid().nullable().optional(),
  latitude: z.number().nullable().optional(),
  longitude: z.number().nullable().optional(),
});

export const POST = withApi(async (request: Request) => {
  const user = await requireApiCapability("CONDUCT_INSPECTION");
  const body = schema.parse(await readJson(request));
  const inspection = await startInspection(body.pandalId, user, body);
  return ok({ id: inspection.id, inspectionCode: inspection.inspectionCode }, 201);
});
