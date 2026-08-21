import { ok, readJson, withApi } from "@/lib/api";
import { requireApiCapability } from "@/lib/auth/rbac";
import { addComplaintEvidence } from "@/lib/services/complaints";
import { saveDataUrl } from "@/lib/services/uploads";
import { z } from "zod";

const schema = z.object({
  files: z
    .array(
      z.object({
        dataUrl: z.string().startsWith("data:image/"),
        caption: z.string().max(300).optional(),
        latitude: z.number().nullable().optional(),
        longitude: z.number().nullable().optional(),
      }),
    )
    .min(1)
    .max(5),
});

export const POST = withApi(async (
  request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  const { id } = await context.params;
  const user = await requireApiCapability("RESPOND_COMPLAINT");
  const body = schema.parse(await readJson(request));

  const stored = [];
  for (const file of body.files) {
    const saved = await saveDataUrl(file.dataUrl, "complaints");
    stored.push({
      ...saved,
      caption: file.caption ?? null,
      latitude: file.latitude ?? null,
      longitude: file.longitude ?? null,
    });
  }

  return ok(await addComplaintEvidence(id, stored, user));
});
