import { ok, readJson, withApi } from "@/lib/api";
import { requireApiCapability } from "@/lib/auth/rbac";
import { submitApplication } from "@/lib/services/applications";
import { applicationSubmitSchema } from "@/lib/validation/application";
import { saveDataUrl } from "@/lib/services/uploads";
import type { ApplicationPayload } from "@/lib/services/applications";

export const POST = withApi(async (
  request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  const { id } = await context.params;
  const user = await requireApiCapability("SUBMIT_APPLICATION");
  const body = applicationSubmitSchema.parse(await readJson(request));

  // Persist each attached document before the transaction that creates the
  // pandal, so a storage failure never leaves a half-built application.
  const storedDocuments = [];
  for (const document of body.documents) {
    const stored = await saveDataUrl(document.dataUrl, "documents");
    storedDocuments.push({ type: document.type, ...stored });
  }

  const result = await submitApplication(
    user,
    id,
    body as unknown as ApplicationPayload,
    storedDocuments,
  );

  return ok({
    applicationCode: result.application.applicationCode,
    pandalCode: result.pandal.pandalCode,
    pandalId: result.pandal.id,
  });
});
