import { useParams } from "react-router-dom";
import { PublicCard, PublicShell } from "@/components/public/shell";
import { ReportForm } from "@/components/forms/report-form";
import { PageLoading } from "@/components/page-state";
import { useApi, useTitle } from "@/lib/hooks";

type PandalHeader = { pandal: { name: string; pandalCode: string } };

export default function ReportPage() {
  useTitle("Report an Issue");
  const { pandalId = "" } = useParams();

  // Only the name and code are needed here; nothing sensitive is loaded.
  const { data, loading, error } = useApi<PandalHeader>(
    `/public/pandal/${encodeURIComponent(pandalId)}`,
  );

  if (loading) {
    return (
      <PublicShell title="Report an Issue">
        <PageLoading />
      </PublicShell>
    );
  }

  if (error || !data) {
    return (
      <PublicShell title="Report an Issue" back={{ href: "/", label: "Back to home" }}>
        <PublicCard>
          <h1 className="text-lg font-semibold text-slate-900">Pandal not found</h1>
          <p className="mt-1 text-sm text-slate-600">
            No pandal is registered against this code. Please check the QR you scanned.
          </p>
        </PublicCard>
      </PublicShell>
    );
  }

  return (
    <PublicShell
      title="Report an Issue"
      back={{ href: `/pandal/${data.pandal.pandalCode}`, label: "Back to pandal" }}
    >
      <ReportForm pandalCode={data.pandal.pandalCode} pandalName={data.pandal.name} />
    </PublicShell>
  );
}
