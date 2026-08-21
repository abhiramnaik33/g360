import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { PublicShell } from "@/components/public/shell";
import { FeedbackForm } from "./feedback-form";

export const metadata: Metadata = { title: "Leave Feedback" };
export const dynamic = "force-dynamic";

export default async function FeedbackPage(
  props: PageProps<"/feedback/[pandalId]">,
) {
  const { pandalId } = await props.params;
  const code = decodeURIComponent(pandalId);

  // Only the name and code are needed; nothing sensitive is loaded.
  const pandal = await prisma.pandal.findUnique({
    where: { pandalCode: code },
    select: { name: true, pandalCode: true },
  });
  if (!pandal) notFound();

  return (
    <PublicShell
      title="Visitor Feedback"
      back={{ href: `/pandal/${pandal.pandalCode}`, label: "Back to pandal" }}
    >
      <FeedbackForm pandalCode={pandal.pandalCode} pandalName={pandal.name} />
    </PublicShell>
  );
}
