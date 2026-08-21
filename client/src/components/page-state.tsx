import { Link } from "react-router-dom";
import { AlertTriangle, Loader2 } from "lucide-react";

/**
 * The three states every data screen has. The Next build got its data before
 * rendering, so these did not exist; in the SPA every screen passes through
 * them, and sharing one implementation keeps them consistent.
 */

export function PageLoading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-cmd-dim">
      <Loader2 className="h-4 w-4 animate-spin" />
      {label}
    </div>
  );
}

export function PageError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex min-h-40 flex-col items-center justify-center gap-3 text-center">
      <AlertTriangle className="h-8 w-8 text-status-crit" />
      <p className="max-w-md text-sm text-cmd-muted">{message}</p>
      {onRetry ? (
        <button
          onClick={onRetry}
          className="rounded-card border border-cmd-border px-3 py-1.5 text-xs text-cmd-muted hover:text-cmd-text"
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}

/** A record that does not exist — the SPA equivalent of Next's notFound(). */
export function NotFound({
  title = "Not found",
  detail = "That record does not exist, or you do not have access to it.",
  backTo = "/dashboard",
  backLabel = "Back to Command Centre",
}: {
  title?: string;
  detail?: string;
  backTo?: string;
  backLabel?: string;
}) {
  return (
    <div className="flex min-h-60 flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-lg font-semibold text-cmd-text">{title}</h1>
      <p className="max-w-md text-sm text-cmd-muted">{detail}</p>
      <Link
        to={backTo}
        className="rounded-card bg-brand px-4 py-2 text-sm font-semibold text-cmd-bg hover:bg-brand-strong"
      >
        {backLabel}
      </Link>
    </div>
  );
}
