import { useSearchParams, useParams } from "react-router-dom";
import { CheckCircle2, Clock, MapPin, Route, ShieldAlert, Truck, Users } from "lucide-react";
import { PublicCard, PublicShell } from "@/components/public/shell";
import { PageLoading } from "@/components/page-state";
import { useApi, useTitle } from "@/lib/hooks";

/**
 * Immersion vehicle pass, read at a checkpoint.
 *
 * Written for a constable holding a phone beside a moving procession at night,
 * so the verdict is the whole screen before any detail is: a green or red band
 * readable at arm's length, then the four facts that let them wave the vehicle
 * on or hold it. No login, because the officer stopping the lorry cannot be
 * made to sign in first; the token in the QR is what authorises the read.
 */

type Pass = {
  passCode: string;
  immersionCode: string;
  status: string;
  pandalName: string | null;
  pandalCode: string | null;
  vehicleType: string | null;
  vehicleNumber: string | null;
  driverName: string | null;
  personCount: number;
  slot: {
    date: string | null;
    startTime: string | null;
    endTime: string | null;
    immersionPointName: string | null;
  } | null;
  holdingAreaName: string | null;
  routeDistanceKm: number | null;
  escortRequired: boolean;
  scans: Array<{ checkpoint: string; scannedAt: string; officerName: string | null }>;
};

type Verification = { valid: boolean; reason: string; pass: Pass | null };

function Row({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2.5 py-2">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
      <div className="min-w-0">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          {label}
        </div>
        <div className="text-sm text-slate-900">{value ?? "Not recorded"}</div>
      </div>
    </div>
  );
}

export default function ImmersionPassPage() {
  useTitle("Vehicle Pass");
  const { passCode = "" } = useParams();
  const [params] = useSearchParams();
  const token = params.get("k") ?? "";

  const { data, loading } = useApi<Verification>(
    `/public/immersion-pass/${encodeURIComponent(passCode)}?k=${encodeURIComponent(token)}`,
  );

  if (loading) {
    return (
      <PublicShell title="Vehicle Pass">
        <PageLoading />
      </PublicShell>
    );
  }

  const pass = data?.pass ?? null;
  const valid = Boolean(data?.valid);

  return (
    <PublicShell title="Vehicle Pass">
      {/* The verdict, before anything else. */}
      <div
        className={
          valid
            ? "rounded-lg border-2 border-green-500 bg-green-50 p-4 text-center"
            : "rounded-lg border-2 border-red-500 bg-red-50 p-4 text-center"
        }
      >
        {valid ? (
          <CheckCircle2 className="mx-auto h-10 w-10 text-green-600" />
        ) : (
          <ShieldAlert className="mx-auto h-10 w-10 text-red-600" />
        )}
        <p
          className={
            valid
              ? "mt-2 text-xl font-bold text-green-900"
              : "mt-2 text-xl font-bold text-red-900"
          }
        >
          {valid ? "Pass valid" : "Do not pass"}
        </p>
        <p className={valid ? "text-sm text-green-800" : "text-sm text-red-800"}>
          {data?.reason ?? "This pass could not be verified"}
        </p>
      </div>

      {pass ? (
        <>
          <PublicCard className="mt-3">
            <div className="flex items-baseline justify-between gap-2">
              <h1 className="text-base font-bold text-slate-900">
                {pass.vehicleNumber ?? "Vehicle not recorded"}
              </h1>
              <span className="shrink-0 font-mono text-xs text-slate-500">
                {pass.passCode}
              </span>
            </div>

            <div className="mt-1 divide-y divide-slate-100">
              <Row
                icon={Truck}
                label="Vehicle and driver"
                value={`${pass.vehicleType ?? "Vehicle"}${pass.driverName ? ` · ${pass.driverName}` : ""}`}
              />
              <Row
                icon={MapPin}
                label="Pandal"
                value={pass.pandalName ?? "Not recorded"}
              />
              <Row
                icon={Clock}
                label="Allotted slot"
                value={
                  pass.slot
                    ? `${pass.slot.date ? new Date(pass.slot.date).toDateString() : ""} ${pass.slot.startTime ?? ""}${pass.slot.endTime ? ` to ${pass.slot.endTime}` : ""}`.trim()
                    : "No slot allotted"
                }
              />
              <Row
                icon={Route}
                label="Immersion point"
                value={
                  pass.slot?.immersionPointName ??
                  pass.holdingAreaName ??
                  "Not recorded"
                }
              />
              <Row
                icon={Users}
                label="Persons declared"
                value={pass.personCount || "Not recorded"}
              />
            </div>

            {pass.escortRequired ? (
              <p className="mt-2 rounded-md bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900">
                Police escort required for this procession.
              </p>
            ) : null}
          </PublicCard>

          {pass.scans.length ? (
            <PublicCard className="mt-3">
              <h2 className="text-sm font-bold text-slate-900">
                Checkpoints already passed
              </h2>
              <ul className="mt-2 space-y-1.5">
                {pass.scans.map((scan, index) => (
                  <li key={index} className="flex items-center gap-2 text-xs text-slate-600">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-green-600" />
                    <span className="font-medium text-slate-900">{scan.checkpoint}</span>
                    <span className="ml-auto shrink-0 tabular-nums">
                      {new Date(scan.scannedAt).toLocaleTimeString()}
                    </span>
                  </li>
                ))}
              </ul>
            </PublicCard>
          ) : null}
        </>
      ) : (
        <PublicCard className="mt-3">
          <p className="text-sm text-slate-700">
            No pass matches this code. Check the QR was scanned fully, and treat
            the vehicle as unpermitted until it is verified another way.
          </p>
        </PublicCard>
      )}
    </PublicShell>
  );
}
