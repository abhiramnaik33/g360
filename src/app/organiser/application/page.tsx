import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { requireCapability } from "@/lib/auth/rbac";
import { ApplicationWizard } from "@/components/forms/application-wizard";
import { Card, CardBody, PageHeader } from "@/components/ui";
import { safeJsonParse } from "@/lib/utils";

export const metadata: Metadata = { title: "New Application" };
export const dynamic = "force-dynamic";

export default async function OrganiserApplicationPage() {
  const user = await requireCapability("SUBMIT_APPLICATION");

  const [organisation, stations, draft] = await Promise.all([
    prisma.organisation.findFirst({ where: { ownerUserId: user.id } }),
    prisma.policeStation.findMany({
      select: { id: true, name: true, ward: true },
      orderBy: { name: "asc" },
    }),
    prisma.application.findFirst({
      where: {
        submittedByUserId: user.id,
        status: { in: ["DRAFT", "CHANGES_REQUESTED"] },
      },
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  if (!organisation) {
    return (
      <Card>
        <CardBody>
          <p className="text-sm text-cmd-muted">
            No organisation is linked to this account. Contact the command centre
            to have your organisation registered before applying.
          </p>
        </CardBody>
      </Card>
    );
  }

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
        existingPayload={
          draft ? safeJsonParse(draft.formData, null) : null
        }
        defaults={{
          organisationName: organisation.name,
          presidentName: organisation.presidentName,
          presidentPhone: organisation.presidentPhone,
          address: organisation.address,
          email: organisation.email ?? user.email,
        }}
      />
    </div>
  );
}
