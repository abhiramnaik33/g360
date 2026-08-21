import Link from "next/link";
import { FileText, Home, ShieldCheck, Waves } from "lucide-react";
import { requireCapability } from "@/lib/auth/rbac";
import { Wordmark } from "@/components/brand";
import { FieldSignOut } from "@/components/field/sign-out";

/** Organiser surface — deliberately narrow: their own pandal and nothing else. */
export default async function OrganiserLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireCapability("USE_ORGANISER_PORTAL");

  const tabs = [
    { href: "/organiser", label: "Home", icon: Home },
    { href: "/organiser/pandals", label: "My Pandals", icon: ShieldCheck },
    { href: "/organiser/application", label: "New Application", icon: FileText },
    { href: "/organiser/immersion", label: "Immersion", icon: Waves },
  ];

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-cmd-border bg-cmd-surface">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5">
          <Wordmark subtitle="Organiser Portal" />
          <span className="ml-auto hidden text-xs text-cmd-dim sm:block">
            {user.name}
          </span>
          <FieldSignOut />
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 pb-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className="flex shrink-0 items-center gap-1.5 rounded-card px-2.5 py-1.5 text-xs text-cmd-muted hover:bg-cmd-surface-2 hover:text-cmd-text"
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5">{children}</main>
    </div>
  );
}
