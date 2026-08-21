import * as React from "react";
import { Link } from "react-router-dom";
import { Logo } from "@/components/brand";
import { PublicFooter } from "@/components/public/footer";
import { cn } from "@/lib/utils";

/**
 * Citizen surface: light, high-contrast, large touch targets. Designed to be
 * read on a phone, outdoors, by someone who has just scanned a code and may be
 * in a hurry.
 */
export function PublicShell({
  children,
  title,
  back,
}: {
  children: React.ReactNode;
  title?: string;
  back?: { href: string; label: string };
}) {
  return (
    <div className="surface-public min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-2xl items-center gap-2.5 px-4 py-3">
          <Link
            to="/"
            aria-label="G-PANDAL 360 home"
            className="flex items-center gap-2.5 hover:opacity-90"
          >
            <Logo className="h-6 w-6 text-amber-600" />
            <div className="leading-tight">
              <div className="text-sm font-bold tracking-wide text-slate-900">
                G-PANDAL <span className="text-amber-600">360</span>
              </div>
              <div className="text-[10px] uppercase tracking-[0.14em] text-slate-500">
                {title ?? "Citizen Services"}
              </div>
            </div>

            {/* Issuing authority, beside the portal wordmark. */}
            <span className="flex shrink-0 items-center border-l border-slate-200 pl-2.5">
              <img
                src="/images/karnataka-state-police.png"
                alt="Karnataka State Police"
                width={161}
                height={160}
                className="h-8 w-auto"
              />
            </span>
          </Link>

          <a
            href="tel:112"
            className="ml-auto rounded-md bg-red-600 px-3 py-1.5 text-xs font-bold text-white"
          >
            Emergency 112
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-5">
        {back ? (
          <Link
            to={back.href}
            className="mb-3 inline-block text-sm text-slate-600 hover:text-amber-700"
          >
            ← {back.label}
          </Link>
        ) : null}
        {children}
      </main>

      <PublicFooter />
    </div>
  );
}

export function PublicCard({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        "rounded-lg border border-slate-200 bg-white p-4 shadow-sm",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function PublicField({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div>
      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        {label}
      </div>
      <div className="mt-0.5 text-sm text-slate-900">{value}</div>
    </div>
  );
}
