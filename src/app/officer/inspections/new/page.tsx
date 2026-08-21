import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireCapability } from "@/lib/auth/rbac";
import { startInspection, CHECKLIST, CHECKLIST_CATEGORIES } from "@/lib/services/inspections";
import { InspectionForm } from "@/components/field/inspection-form";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "New Inspection" };
export const dynamic = "force-dynamic";

export default async function NewInspectionPage(
  props: PageProps<"/officer/inspections/new">,
) {
  const user = await requireCapability("CONDUCT_INSPECTION");
  const search = await props.searchParams;
  const pandalId = typeof search.pandal === "string" ? search.pandal : null;
  const complaintId = typeof search.complaint === "string" ? search.complaint : null;
  if (!pandalId) redirect("/officer/nearby");

  const pandal = await prisma.pandal.findUnique({
    where: { id: pandalId },
    include: { location: true },
  });
  if (!pandal) notFound();

  // Reuse an inspection this officer already has open for the pandal rather
  // than minting a new code every time the page is refreshed.
  const existing = await prisma.safetyInspection.findFirst({
    where: { pandalId, officerUserId: user.id, status: "IN_PROGRESS" },
    orderBy: { createdAt: "desc" },
  });

  const inspection =
    existing ??
    (await startInspection(pandalId, user, {
      type: complaintId ? "COMPLAINT_DRIVEN" : "ROUTINE",
      complaintId,
    }));

  return (
    <div className="space-y-3">
      <PageHeader
        title="Digital Inspection"
        subtitle={inspection.inspectionCode}
      />
      <InspectionForm
        inspectionId={inspection.id}
        pandal={{
          id: pandal.id,
          name: pandal.name,
          code: pandal.pandalCode,
          latitude: pandal.location?.latitude ?? null,
          longitude: pandal.location?.longitude ?? null,
          address: pandal.location?.address ?? "",
        }}
        checklist={CHECKLIST.map((item) => ({ ...item }))}
        categories={CHECKLIST_CATEGORIES.map((c) => ({ ...c }))}
      />
    </div>
  );
}
