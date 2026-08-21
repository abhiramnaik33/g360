"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Star } from "lucide-react";
import { PublicCard } from "@/components/public/shell";
import { RATING_LABELS } from "@/lib/constants/domain";

/**
 * Visitor feedback: a rating and, if they want, a few words.
 *
 * Deliberately short — this is filled in standing at the pandal. Anything that
 * needs an officer to act on it belongs in "Report an Issue", which is a
 * separate action on the QR page.
 */
export function FeedbackForm({
  pandalCode,
  pandalName,
}: {
  pandalCode: string;
  pandalName: string;
}) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [name, setName] = useState("");
  const [anonymous, setAnonymous] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!rating) {
      setError("Please choose a rating.");
      return;
    }
    setBusy(true);
    setError(null);

    const response = await fetch("/api/public/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pandalCode,
        rating,
        comment: comment.trim() || null,
        visitorName: anonymous ? null : name.trim() || null,
        isAnonymous: anonymous,
      }),
    });
    const payload = await response.json().catch(() => ({}));
    setBusy(false);

    if (!response.ok || !payload.ok) {
      setError(payload.error ?? "Could not submit your feedback.");
      return;
    }
    setDone(true);
  }

  if (done) {
    return (
      <PublicCard>
        <div className="flex flex-col items-center py-6 text-center">
          <CheckCircle2 className="h-14 w-14 text-emerald-600" />
          <h2 className="mt-3 text-lg font-bold text-slate-900">
            Thank you for your feedback
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            The organisers can see what visitors think, and the police are
            alerted when a pandal is rated poorly.
          </p>
          <Link
            href={`/pandal/${pandalCode}`}
            className="mt-5 rounded-md bg-slate-900 px-5 py-3 text-sm font-bold text-white"
          >
            Back to pandal
          </Link>
        </div>
      </PublicCard>
    );
  }

  const shown = hover || rating;

  return (
    <form onSubmit={submit} className="space-y-4">
      <PublicCard>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Your visit to
        </div>
        <div className="mt-0.5 text-base font-semibold text-slate-900">
          {pandalName}
        </div>
        <div className="font-mono text-xs text-slate-500">{pandalCode}</div>
      </PublicCard>

      <PublicCard>
        <h2 className="text-sm font-semibold text-slate-900">
          How was your visit?
        </h2>

        <div
          className="mt-3 flex items-center gap-1"
          onMouseLeave={() => setHover(0)}
        >
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => setRating(star)}
              onMouseEnter={() => setHover(star)}
              aria-label={`${star} star${star > 1 ? "s" : ""} — ${RATING_LABELS[star]}`}
              aria-pressed={rating === star}
              className="p-1"
            >
              <Star
                className={`h-9 w-9 transition-colors ${
                  star <= shown
                    ? "fill-amber-500 text-amber-500"
                    : "text-slate-300"
                }`}
              />
            </button>
          ))}
          {shown ? (
            <span className="ml-2 text-sm font-semibold text-slate-700">
              {RATING_LABELS[shown]}
            </span>
          ) : null}
        </div>
      </PublicCard>

      <PublicCard>
        <h2 className="text-sm font-semibold text-slate-900">
          Anything you want to add?{" "}
          <span className="font-normal text-slate-500">(optional)</span>
        </h2>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          rows={4}
          maxLength={1000}
          placeholder="Decoration, arrangements, queue, cleanliness, parking…"
          className="mt-2 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none"
        />

        <label className="mt-3 flex items-center gap-2 text-sm text-slate-800">
          <input
            type="checkbox"
            checked={anonymous}
            onChange={(e) => setAnonymous(e.target.checked)}
            className="h-4 w-4 accent-amber-600"
          />
          Leave feedback anonymously
        </label>
        {!anonymous ? (
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            className="mt-2 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        ) : null}
      </PublicCard>

      {error ? (
        <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={busy || !rating}
        className="w-full rounded-lg bg-amber-500 px-4 py-4 text-base font-bold text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? "Submitting…" : "Submit Feedback"}
      </button>

      <p className="pb-2 text-center text-xs text-slate-500">
        Is something wrong or unsafe?{" "}
        <Link
          href={`/report/${pandalCode}`}
          className="font-semibold text-amber-700 underline"
        >
          Report an issue instead
        </Link>
      </p>
    </form>
  );
}
