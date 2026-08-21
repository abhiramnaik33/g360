import type { Metadata } from "next";
import { PublicShell } from "@/components/public/shell";
import { HostForm } from "./host-form";

export const metadata: Metadata = { title: "Host a Pandal" };
export const dynamic = "force-dynamic";

export default function HostPage() {
  // Server component: computed once per request so the client form stays pure.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const iso = (offsetDays: number) =>
    new Date(now + offsetDays * 86_400_000).toISOString().slice(0, 10);

  return (
    <PublicShell title="Host Registration" back={{ href: "/", label: "Back to home" }}>
      <div className="mb-5">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Register your pandal
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          One form. Once you submit, the police review it and you receive your
          Pandal ID and QR code on approval.
        </p>
      </div>
      <HostForm defaultDates={{ start: iso(0), end: iso(10) }} />
    </PublicShell>
  );
}
