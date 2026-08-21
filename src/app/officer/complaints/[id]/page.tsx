import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClipboardCheck, Navigation, Phone } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireCapability } from "@/lib/auth/rbac";
import { FieldComplaintActions } from "@/components/field/complaint-actions";
import { EvidenceUploader } from "@/components/command/evidence-uploader";
import {
  ComplaintStatusBadge,
  PriorityBadge,
  SlaBadge,
} from "@/components/command/status";
import { Card, CardBody, CardHeader, DataList, PageHeader } from "@/components/ui";
import {
  COMPLAINT_CATEGORY_LABELS,
  type ComplaintCategory,
} from "@/lib/constants/domain";
import { formatDateTime, relativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata(
  props: PageProps<"/officer/complaints/[id]">,
): Promise<Metadata> {
  const { id } = await props.params;
  const complaint = await prisma.complaint.findUnique({
    where: { id },
    select: { complaintCode: true },
  });
  return { title: complaint?.complaintCode ?? "Complaint" };
}

export default async function FieldComplaintPage(
  props: PageProps<"/officer/complaints/[id]">,
) {
  const { id } = await props.params;
  await requireCapability("USE_FIELD_APP");

  const complaint = await prisma.complaint.findUnique({
    where: { id },
    include: {
      pandal: {
        include: {
          location: true,
          organisation: { select: { presidentName: true, presidentPhone: true } },
        },
      },
      evidence: { orderBy: { createdAt: "asc" } },
      actions: { orderBy: { createdAt: "asc" } },
    },
  });

  if (!complaint) notFound();

  const location = complaint.pandal?.location;
  const target =
    complaint.latitude && complaint.longitude
      ? { lat: complaint.latitude, lng: complaint.longitude }
      : location
        ? { lat: location.latitude, lng: location.longitude }
        : null;

  return (
    <div className="space-y-3">
      <PageHeader
        breadcrumb={
          <Link href="/officer/complaints" className="text-xs text-cmd-dim">
            ← My complaints
          </Link>
        }
        title={
          COMPLAINT_CATEGORY_LABELS[complaint.category as ComplaintCategory] ??
          complaint.category
        }
        subtitle={complaint.complaintCode}
      />

      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <PriorityBadge priority={complaint.priority} />
          <ComplaintStatusBadge status={complaint.status} />
          <span className="ml-auto">
            <SlaBadge
              dueAt={complaint.slaDueAt}
              resolvedAt={complaint.resolvedAt}
              breached={complaint.slaBreached}
            />
          </span>
        </div>
        <p className="mt-2 text-sm text-cmd-text">{complaint.description}</p>
        <p className="mt-1.5 text-[11px] text-cmd-dim">
          Reported {relativeTime(complaint.reportedAt)} ·{" "}
          {formatDateTime(complaint.reportedAt)}
        </p>
      </Card>

      {/* Field actions — the three things an officer does at the spot */}
      <div className="grid grid-cols-3 gap-2">
        {target ? (
          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${target.lat},${target.lng}`}
            target="_blank"
            rel="noreferrer"
            className="flex flex-col items-center gap-1 rounded-card border border-cmd-border-strong py-3 text-[11px] font-medium text-cmd-text active:bg-cmd-surface-2"
          >
            <Navigation className="h-4 w-4" />
            Navigate
          </a>
        ) : null}
        {complaint.pandal ? (
          <Link
            href={`/officer/inspections/new?pandal=${complaint.pandal.id}&complaint=${complaint.id}`}
            className="flex flex-col items-center gap-1 rounded-card bg-brand py-3 text-[11px] font-bold text-cmd-bg active:bg-brand-strong"
          >
            <ClipboardCheck className="h-4 w-4" />
            Inspect
          </Link>
        ) : null}
        {complaint.pandal?.organisation.presidentPhone ? (
          <a
            href={`tel:${complaint.pandal.organisation.presidentPhone}`}
            className="flex flex-col items-center gap-1 rounded-card border border-cmd-border-strong py-3 text-[11px] font-medium text-cmd-text active:bg-cmd-surface-2"
          >
            <Phone className="h-4 w-4" />
            Organiser
          </a>
        ) : null}
      </div>

      {complaint.pandal ? (
        <Card>
          <CardHeader title="Pandal" subtitle={complaint.pandal.pandalCode} />
          <CardBody>
            <DataList
              columns={1}
              items={[
                { label: "Name", value: complaint.pandal.name },
                { label: "Address", value: location?.address ?? "—" },
                { label: "Landmark", value: location?.landmark ?? "—" },
                {
                  label: "Risk",
                  value: `${complaint.pandal.currentRiskScore} · ${complaint.pandal.currentRiskLevel}`,
                },
                {
                  label: "Organiser",
                  value: `${complaint.pandal.organisation.presidentName} · ${complaint.pandal.organisation.presidentPhone}`,
                },
              ]}
            />
            <Link
              href={`/pandals/${complaint.pandal.id}`}
              className="mt-2 block text-xs font-medium text-brand"
            >
              Open Pandal 360 →
            </Link>
          </CardBody>
        </Card>
      ) : null}

      {complaint.evidence.length ? (
        <Card>
          <CardHeader title="Evidence" />
          <CardBody>
            <div className="grid grid-cols-3 gap-2">
              {complaint.evidence.map((file) => (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  key={file.id}
                  src={file.filePath}
                  alt={file.caption ?? file.fileName}
                  className="h-24 w-full rounded-card bg-cmd-surface-3 object-cover"
                />
              ))}
            </div>
          </CardBody>
        </Card>
      ) : null}

      <Card>
        <CardHeader title="Record Your Response" />
        <CardBody className="space-y-3">
          <FieldComplaintActions
            complaintId={complaint.id}
            status={complaint.status}
          />
          <EvidenceUploader complaintId={complaint.id} />
        </CardBody>
      </Card>

      {complaint.actions.length ? (
        <Card>
          <CardHeader title="Action Log" />
          <ul className="divide-y divide-cmd-border">
            {complaint.actions.map((action) => (
              <li key={action.id} className="px-3 py-2">
                <div className="text-xs font-medium text-cmd-text">
                  {action.actionType}
                </div>
                <div className="text-[11px] text-cmd-muted">{action.note}</div>
                <div className="text-[10px] text-cmd-dim">
                  {action.actorName} · {formatDateTime(action.createdAt)}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
