import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PublicCard, PublicShell } from "@/components/public/shell";

export const metadata: Metadata = { title: "Track a Complaint" };

async function lookup(formData: FormData) {
  "use server";
  const reference = String(formData.get("reference") ?? "").trim();
  if (!reference) return;
  redirect(`/track/${encodeURIComponent(reference)}`);
}

export default function TrackLookupPage() {
  return (
    <PublicShell title="Track a Complaint">
      <PublicCard>
        <h1 className="text-lg font-semibold text-slate-900">
          Track your complaint
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Enter the Complaint ID you received after submitting your report.
        </p>

        <form action={lookup} className="mt-4 space-y-3">
          <input
            name="reference"
            required
            placeholder="CMP-2026-000123"
            className="w-full rounded-md border border-slate-300 px-3 py-3 font-mono text-sm uppercase text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-amber-500 focus:outline-none"
          />
          <button
            type="submit"
            className="w-full rounded-lg bg-slate-900 px-4 py-3 text-sm font-bold text-white"
          >
            Track
          </button>
        </form>
      </PublicCard>
    </PublicShell>
  );
}
