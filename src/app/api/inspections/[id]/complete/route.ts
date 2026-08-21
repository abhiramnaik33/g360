import { z } from "zod";
import { ok, readJson, withApi } from "@/lib/api";
import { requireApiCapability } from "@/lib/auth/rbac";
import { completeInspection } from "@/lib/services/inspections";

const schema = z.object({
  answers: z
    .array(
      z.object({
        code: z.string().max(64),
        result: z.enum(["YES", "NO", "NA"]),
        remarks: z.string().max(500).nullable().optional(),
      }),
    )
    .min(1),
  remarks: z.string().max(2000).nullable().optional(),
  latitude: z.number().nullable().optional(),
  longitude: z.number().nullable().optional(),
  evidence: z
    .array(
      z.object({
        dataUrl: z.string().startsWith("data:image/"),
        caption: z.string().max(300).nullable().optional(),
      }),
    )
    .max(6)
    .optional(),
});

export const POST = withApi(async (
  request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  const { id } = await context.params;
  const user = await requireApiCapability("CONDUCT_INSPECTION");
  const body = schema.parse(await readJson(request));
  return ok(await completeInspection(id, user, body));
});
