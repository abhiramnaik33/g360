import { ApplicationWizard } from "@/components/forms/application-wizard";
import { Card, CardBody, PageHeader } from "@/components/ui";
import { PageError, PageLoading } from "@/components/page-state";
import { useApi, useTitle } from "@/lib/hooks";
import { useUser } from "@/lib/session";
import type { Application, OrganisationRef, ReferenceData } from "@/lib/types";

type DraftPayload = {
  organisation: OrganisationRef | null;
  draft: (Application & { formData?: Record<string, unknown> }) | null;
};

export default function OrganiserApplicationPage() {
  useTitle("New Application");
  const user = useUser();

  const draftQuery = useApi<DraftPayload>("/organiser/application-draft");
  const reference = useApi<ReferenceData>("/command/reference");

  if (draftQuery.loading || reference.loading) return <PageLoading />;
  if (draftQuery.error || !draftQuery.data) {
    return (
      <PageError
        message={draftQuery.error ?? "Could not open the application"}
        onRetry={draftQuery.reload}
      />
    );
  }

  const { organisation, draft } = draftQuery.data;

  if (!organisation) {
    return (
      <Card>
        <CardBody>
          <p className="text-sm text-cmd-muted">
            No organisation is linked to this account. Contact the command centre to have
            your organisation registered before applying.
          </p>
        </CardBody>
      </Card>
    );
  }

  const stations = (reference.data?.stations ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    ward: s.ward ?? "",
  }));

  return (
    <div className="space-y-4">
      <PageHeader
        title="Pandal Permission Application"
        subtitle={
          draft
            ? `Continuing draft ${draft.applicationCode}`
            : "Eight steps. Your progress is saved as you go."
        }
      />
      <ApplicationWizard
        stations={stations}
        existingApplicationId={draft?.id}
        existingPayload={draft?.formData ?? null}
        defaults={{
          organisationName: organisation.name,
          presidentName: organisation.presidentName ?? "",
          presidentPhone: organisation.presidentPhone ?? "",
          address: organisation.address ?? "",
          email: organisation.email ?? user.email,
        }}
      />
    </div>
  );
}
