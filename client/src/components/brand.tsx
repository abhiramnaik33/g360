import * as React from "react";
import { cn } from "@/lib/utils";

/** The G-PANDAL 360 mark: a stylised pandal arch over a location pin. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={cn("h-7 w-7", className)}
      role="img"
      aria-label="G-PANDAL 360"
    >
      <path
        d="M16 3 4 11v18h24V11L16 3Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M11 29V19a5 5 0 0 1 10 0v10"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="17" r="2.2" fill="currentColor" />
    </svg>
  );
}

export function Wordmark({
  className,
  subtitle,
}: {
  className?: string;
  subtitle?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <Logo className="text-brand" />
      <div className="leading-tight">
        <div className="text-sm font-bold tracking-wide text-cmd-text">
          G-PANDAL <span className="text-brand">360</span>
        </div>
        {subtitle ? (
          <div className="text-[10px] uppercase tracking-[0.14em] text-cmd-dim">
            {subtitle}
          </div>
        ) : null}
      </div>

      {/* Issuing authority. The crest is cut out on transparency so it reads
          on the dark command surface as well as the light citizen header. */}
      <img
        src="/images/karnataka-state-police.png"
        alt="Karnataka State Police"
        width={161}
        height={160}
        className="h-8 w-auto shrink-0 border-l border-cmd-border pl-2.5"
      />
    </div>
  );
}
