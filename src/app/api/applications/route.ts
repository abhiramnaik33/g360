import { ok, readJson, withApi } from "@/lib/api";
import { requireApiCapability } from "@/lib/auth/rbac";
import { saveDraft } from "@/lib/services/applications";
import { applicationDraftSchema } from "@/lib/validation/application";
import type { ApplicationPayload } from "@/lib/services/applications";

/** Saves or updates the organiser's working draft between wizard steps. */
export const POST = withApi(async (request: Request) => {
  const user = await requireApiCapability("SUBMIT_APPLICATION");
  const body = applicationDraftSchema.parse(await readJson(request));

  const application = await saveDraft(
    user,
    body.payload as Partial<ApplicationPayload>,
    body.step,
    body.applicationId,
  );

  return ok({
    id: application.id,
    applicationCode: application.applicationCode,
    currentStep: application.currentStep,
  });
});
