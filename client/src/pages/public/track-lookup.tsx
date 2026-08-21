import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { PublicCard, PublicShell } from "@/components/public/shell";
import { useTitle } from "@/lib/hooks";

export default function TrackLookupPage() {
  useTitle("Track a Complaint");
  const navigate = useNavigate();
  const [reference, setReference] = useState("");

  function lookup(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = reference.trim();
    if (!trimmed) return;
    navigate(`/track/${encodeURIComponent(trimmed)}`);
  }

  return (
    <PublicShell title="Track a Complaint">
      <PublicCard>
        <h1 className="text-lg font-semibold text-slate-900">Track your complaint</h1>
        <p className="mt-1 text-sm text-slate-600">
          Enter the Complaint ID you received after submitting your report.
        </p>

        <form onSubmit={lookup} className="mt-4 space-y-3">
          <input
            name="reference"
            required
            value={reference}
            onChange={(e) => setReference(e.target.value)}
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
