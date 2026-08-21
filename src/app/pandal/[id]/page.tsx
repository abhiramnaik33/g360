import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  LifeBuoy,
  MapPin,
  MessageSquarePlus,
  Phone,
  ShieldX,
  Star,
  XCircle,
} from "lucide-react";
import { getPublicPandal, type PublicVerification } from "@/lib/services/public-pandal";
import { registerScan } from "@/lib/services/qr";
import { getFeedbackSummary } from "@/lib/services/feedback";
import { PublicCard, PublicField, PublicShell } from "@/components/public/shell";
import { formatDate } from "@/lib/utils";
import { RESOURCE_TYPE_LABELS, type ResourceType } from "@/lib/constants/domain";

export const dynamic = "force-dynamic";

export async function generateMetadata(
  props: PageProps<"/pandal/[id]">,
): Promise<Metadata> {
  const { id } = await props.params;
  return { title: `Pandal ${decodeURIComponent(id)}` };
}

/** The banner is the whole point of the page — it must be unmistakable. */
const VERIFICATION: Record<
  PublicVerification,
  { title: string; body: string; tone: "ok" | "warn" | "crit"; icon: React.ElementType }
> = {
  VALID: {
    title: "PERMISSION VALID",
    body: "This pandal holds a valid permission from the district administration.",
    tone: "ok",
    icon: CheckCircle2,
  },
  EXPIRED: {
    title: "PERMISSION EXPIRED",
    body: "The permission for this pandal is no longer valid. Please inform the local police.",
    tone: "crit",
    icon: XCircle,
  },
  REVOKED: {
    title: "PERMISSION REVOKED",
    body: "The permission for this pandal has been revoked by the authorities.",
    tone: "crit",
    icon: ShieldX,
  },
  NOT_ACTIVE: {
    title: "PERMISSION NOT ACTIVE",
    body: "This pandal has not been activated. Its application may still be under review.",
    tone: "warn",
    icon: AlertTriangle,
  },
  UNKNOWN_CODE: {
    title: "PANDAL NOT FOUND",
    body: "No pandal is registered against this code.",
    tone: "crit",
    icon: XCircle,
  },
  QR_SUPERSEDED: {
    title: "OUTDATED QR CODE",
    body: "This printed code has been replaced by a newer one. The details below are current, but please ask the organiser to display the latest QR.",
    tone: "warn",
    icon: AlertTriangle,
  },
};

const TONES = {
  ok: "border-emerald-300 bg-emerald-50 text-emerald-900",
  warn: "border-amber-300 bg-amber-50 text-amber-900",
  crit: "border-red-300 bg-red-50 text-red-900",
} as const;

const ICON_TONES = {
  ok: "text-emerald-600",
  warn: "text-amber-600",
  crit: "text-red-600",
} as const;

export default async function PublicPandalPage(
  props: PageProps<"/pandal/[id]">,
) {
  const { id } = await props.params;
  const search = await props.searchParams;
  const token = typeof search.k === "string" ? search.k : undefined;

  const pandal = await getPublicPandal(decodeURIComponent(id), token);
  if (!pandal) notFound();

  // Recorded for the command centre's scan counter; never blocks the page.
  await registerScan(pandal.id);
  const feedback = await getFeedbackSummary(pandal.id, 5);

  const status = VERIFICATION[pandal.verification];
  const Icon = status.icon;

  return (
    <PublicShell title="Pandal Verification">
      {/* ---- VERIFICATION BANNER ---- */}
      <div className={`rounded-lg border-2 p-4 ${TONES[status.tone]}`}>
        <div className="flex items-start gap-3">
          <Icon className={`mt-0.5 h-6 w-6 shrink-0 ${ICON_TONES[status.tone]}`} />
          <div>
            <h1 className="text-lg font-bold tracking-tight">{status.title}</h1>
            <p className="mt-1 text-sm">{status.body}</p>
          </div>
        </div>
      </div>

      {/* ---- IDENTITY ---- */}
      <PublicCard className="mt-4">
        <h2 className="text-lg font-semibold text-slate-900">{pandal.name}</h2>
        <p className="mt-0.5 font-mono text-xs text-slate-500">
          {pandal.pandalCode}
        </p>

        <div className="mt-4 grid grid-cols-2 gap-4">
          <PublicField
            label="Permission Valid From"
            value={formatDate(pandal.permissionValidFrom)}
          />
          <PublicField
            label="Permission Valid To"
            value={
              <span
                className={
                  pandal.verification === "EXPIRED" ? "font-semibold text-red-700" : ""
                }
              >
                {formatDate(pandal.permissionValidTo)}
              </span>
            }
          />
          {pandal.soundHours ? (
            <PublicField label="Permitted Sound Hours" value={pandal.soundHours} />
          ) : null}
          <PublicField
            label="Registered Police Station"
            value={pandal.policeStationName ?? "—"}
          />
        </div>
      </PublicCard>

      {/* ---- LOCATION ---- */}
      <PublicCard className="mt-4">
        <div className="flex items-start gap-2">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Approved Location
            </div>
            <p className="mt-0.5 text-sm text-slate-900">{pandal.address}</p>
            {pandal.landmark ? (
              <p className="text-sm text-slate-600">{pandal.landmark}</p>
            ) : null}
            <p className="text-xs text-slate-500">Ward: {pandal.ward}</p>
          </div>
        </div>
        {pandal.latitude && pandal.longitude ? (
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${pandal.latitude},${pandal.longitude}`}
            target="_blank"
            rel="noreferrer"
            className="mt-3 block rounded-md border border-slate-300 px-3 py-2 text-center text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Open in Maps
          </a>
        ) : null}
      </PublicCard>

      {/* ---- ACTIONS ---- */}
      {/* Two distinct jobs, never blurred: rate the visit, or raise a problem
          that puts an officer on a clock. */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Link
          href={`/feedback/${pandal.pandalCode}`}
          className="flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-4 text-base font-bold text-slate-900 shadow-sm hover:bg-amber-600"
        >
          <Star className="h-5 w-5" />
          Leave Feedback
        </Link>
        <Link
          href={`/report/${pandal.pandalCode}`}
          className="flex items-center justify-center gap-2 rounded-lg border-2 border-red-300 bg-white px-4 py-4 text-base font-bold text-red-800 hover:bg-red-50"
        >
          <MessageSquarePlus className="h-5 w-5" />
          Report an Issue
        </Link>
      </div>
      <a
        href="#help"
        className="mt-3 flex items-center justify-center gap-2 rounded-lg border-2 border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50"
      >
        <LifeBuoy className="h-5 w-5" />
        Find Help Nearby
      </a>

      {/* ---- WHAT VISITORS SAID ---- */}
      {feedback.total > 0 ? (
        <PublicCard className="mt-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              What visitors said
            </h3>
            <span className="flex items-center gap-1 rounded bg-amber-50 px-2 py-1 text-sm font-bold text-amber-800">
              <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
              {feedback.average} / 5
              <span className="font-normal text-amber-700">
                ({feedback.total})
              </span>
            </span>
          </div>

          <ul className="mt-3 divide-y divide-slate-100">
            {feedback.recent
              .filter((entry) => entry.comment)
              .map((entry) => (
                <li key={entry.id} className="py-2.5">
                  <div className="flex items-center gap-1">
                    {Array.from({ length: entry.rating }).map((_, i) => (
                      <Star
                        key={i}
                        className="h-3.5 w-3.5 fill-amber-500 text-amber-500"
                      />
                    ))}
                    <span className="ml-1 text-[11px] text-slate-500">
                      {entry.isAnonymous ? "Anonymous visitor" : entry.visitorName}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-700">{entry.comment}</p>
                </li>
              ))}
          </ul>
        </PublicCard>
      ) : null}

      {/* ---- EMERGENCY GUIDANCE ---- */}
      <PublicCard className="mt-4" >
        <h3 className="text-sm font-semibold text-slate-900">
          In an emergency
        </h3>
        <ul className="mt-2 space-y-1.5 text-sm text-slate-700">
          <li>• Do not panic or push. Move calmly towards the nearest exit.</li>
          <li>
            • This pandal has {pandal.emergencyExits} marked emergency exit
            {pandal.emergencyExits === 1 ? "" : "s"}
            {pandal.firstAidAvailable ? " and a first-aid point" : ""}.
          </li>
          <li>• Alert a volunteer or the nearest police personnel immediately.</li>
          <li>• For fire, call 101. For medical help, call 108. Police: 100.</li>
        </ul>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {[
            { label: "Police", number: "100" },
            { label: "Fire", number: "101" },
            { label: "Ambulance", number: "108" },
          ].map((line) => (
            <a
              key={line.number}
              href={`tel:${line.number}`}
              className="flex flex-col items-center rounded-md border border-slate-300 py-2 hover:bg-slate-50"
            >
              <span className="text-lg font-bold text-slate-900">
                {line.number}
              </span>
              <span className="text-[11px] text-slate-500">{line.label}</span>
            </a>
          ))}
        </div>
      </PublicCard>

      {/* ---- NEAREST HELP ---- */}
      <PublicCard className="mt-4" >
        <h3 id="help" className="text-sm font-semibold text-slate-900">
          Nearest help points
        </h3>
        <ul className="mt-2 divide-y divide-slate-100">
          {pandal.nearestHelp.map((resource) => (
            <li
              key={resource.name}
              className="flex items-center gap-3 py-2.5"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-slate-900">
                  {resource.name}
                </div>
                <div className="text-[11px] text-slate-500">
                  {RESOURCE_TYPE_LABELS[resource.type as ResourceType] ??
                    resource.type}
                </div>
              </div>
              {resource.phone ? (
                <a
                  href={`tel:${resource.phone}`}
                  className="flex shrink-0 items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white"
                >
                  <Phone className="h-3 w-3" />
                  Call
                </a>
              ) : null}
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${resource.lat},${resource.lng}`}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
              >
                Route
              </a>
            </li>
          ))}
        </ul>
      </PublicCard>

      <p className="mt-4 text-center text-xs text-slate-500">
        Already reported something?{" "}
        <Link href="/track" className="font-semibold text-amber-700 underline">
          Track your complaint
        </Link>
      </p>
    </PublicShell>
  );
}
