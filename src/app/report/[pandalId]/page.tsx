import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { PublicShell } from "@/components/public/shell";
import { ReportForm } from "./report-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Report an Issue" };

export default async function ReportPage(props: PageProps<"/report/[pandalId]">) {
  const { pandalId } = await props.params;
  const code = decodeURIComponent(pandalId);

  // Only the name and code are needed here; nothing sensitive is loaded.
  const pandal = await prisma.pandal.findUnique({
    where: { pandalCode: code },
    select: { name: true, pandalCode: true },
  });
  if (!pandal) notFound();

  return (
    <PublicShell
      title="Report an Issue"
      back={{ href: `/pandal/${pandal.pandalCode}`, label: "Back to pandal" }}
    >
      <ReportForm pandalCode={pandal.pandalCode} pandalName={pandal.name} />
    </PublicShell>
  );
}
