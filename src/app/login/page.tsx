import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/brand";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign In" };

export default async function LoginPage(props: PageProps<"/login">) {
  const params = await props.searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      {/* Left: identity + mission statement */}
      <section className="relative hidden flex-col justify-between border-r border-cmd-border bg-cmd-surface p-10 lg:flex">
        <Wordmark subtitle="Festival Command Platform" />

        <div className="max-w-md">
          <h1 className="text-2xl font-semibold leading-snug text-cmd-text">
            Know every Pandal.
            <br />
            <span className="text-cmd-muted">
              Know its location. Know its permission. Know its risk. Know every
              complaint. Know who is responding.
            </span>
          </h1>

          <ul className="mt-8 space-y-2.5 text-sm text-cmd-muted">
            {[
              "Digital permission lifecycle across five departments",
              "Live GIS command map with risk and complaint layers",
              "Citizen QR reporting with SLA-tracked response",
              "Field inspection with GPS-verified evidence",
              "Immersion slotting, routing and closure",
            ].map((line) => (
              <li key={line} className="flex gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                {line}
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-cmd-dim">
          Restricted system. All activity is recorded in the audit trail.
        </p>
      </section>

      {/* Right: sign-in */}
      <section className="flex flex-col items-center justify-center px-6 py-12">
        <div className="mb-8 lg:hidden">
          <Wordmark subtitle="Festival Command Platform" />
        </div>

        <div className="w-full max-w-sm">
          <h2 className="text-lg font-semibold text-cmd-text">
            Officer &amp; Organiser Sign In
          </h2>
          <p className="mt-1 mb-6 text-sm text-cmd-muted">
            Citizens do not need an account — scan the QR at any pandal to
            report an issue.
          </p>
        </div>

        <LoginForm next={next} />

        <p className="mt-8 text-center text-xs text-cmd-dim">
          Reporting an issue?{" "}
          <Link href="/" className="text-brand hover:underline">
            Find a pandal
          </Link>
        </p>
      </section>
    </main>
  );
}
