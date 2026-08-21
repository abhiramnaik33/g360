import type { Metadata } from "next";
import Link from "next/link";
import { ShieldX } from "lucide-react";

export const metadata: Metadata = { title: "Access Denied" };

export default function DeniedPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <ShieldX className="h-12 w-12 text-status-crit" />
      <h1 className="mt-4 text-xl font-semibold text-cmd-text">
        You do not have access to this screen
      </h1>
      <p className="mt-2 max-w-md text-sm text-cmd-muted">
        Your role does not carry the capability required for this page. The
        attempt has been recorded. Contact the command centre if you believe
        this is an error.
      </p>
      <Link
        href="/dashboard"
        className="mt-6 rounded-card bg-brand px-4 py-2 text-sm font-semibold text-cmd-bg hover:bg-brand-strong"
      >
        Back to Command Centre
      </Link>
    </main>
  );
}
