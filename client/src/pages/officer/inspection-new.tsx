import { useEffect, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { InspectionForm } from "@/components/field/inspection-form";
import { PageHeader } from "@/components/ui";
import { NotFound, PageError, PageLoading } from "@/components/page-state";
import { api, postEnvelope } from "@/lib/api";
import { useApi, useTitle } from "@/lib/hooks";
import type { Pandal } from "@/lib/types";

type ChecklistPayload = {
  items: Array<{ category: string; code: string; label: string; critical: boolean }>;
  categories: Array<{ key: string; label: string }>;
};

type Started = { id: string; inspectionCode: string };

/**
 * Opens the digital inspection form.
 *
 * The Next build created the inspection while rendering the page; here the
 * client asks the API to open one, and the endpoint hands back the officer's
 * existing in-progress inspection rather than minting a new code on refresh.
 */
export default function NewInspectionPage() {
  useTitle("New Inspection");
  const pandalId = useSearchParams()[0].get("pandal");

  const pandalQuery = useApi<{ pandal: Pandal }>(pandalId ? `/pandals/${pandalId}` : null);
  const checklist = useApi<ChecklistPayload>("/inspections/checklist");

  const [inspection, setInspection] = useState<Started | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!pandalId) return;
    let cancelled = false;

    postEnvelope<Started>("/inspections", { pandalId }).then((payload) => {
      if (cancelled) return;
      if (payload.ok) setInspection(payload.data);
      else setError(payload.error);
    });

    return () => {
      cancelled = true;
    };
  }, [pandalId]);

  // Without a pandal there is nothing to inspect — send the officer to pick one.
  if (!pandalId) return <Navigate to="/officer/nearby" replace />;

  if (pandalQuery.status === 404) {
    return (
      <NotFound
        title="Pandal not found"
        backTo="/officer/nearby"
        backLabel="Back to nearby pandals"
      />
    );
  }

  if (error) return <PageError message={error} />;
  if (!inspection || !pandalQuery.data || !checklist.data) {
    return <PageLoading label="Opening the inspection…" />;
  }

  const pandal = pandalQuery.data.pandal;

  return (
    <div className="space-y-3">
      <PageHeader title="Digital Inspection" subtitle={inspection.inspectionCode} />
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
        checklist={checklist.data.items}
        categories={checklist.data.categories}
      />
    </div>
  );
}
