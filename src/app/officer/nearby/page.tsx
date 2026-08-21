import type { Metadata } from "next";
import Link from "next/link";
import { requireCapability } from "@/lib/auth/rbac";
import { getFieldHome } from "@/lib/services/field";
import { NearbyList } from "@/components/field/nearby-list";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Nearby Pandals" };
export const dynamic = "force-dynamic";

export default async function NearbyPage(props: PageProps<"/officer/nearby">) {
  const user = await requireCapability("USE_FIELD_APP");
  const search = await props.searchParams;
  const filter = typeof search.filter === "string" ? search.filter : "all";

  const { nearby, station } = await getFieldHome(user);

  return (
    <div className="space-y-3">
      <PageHeader
        title="Nearby Pandals"
        subtitle={
          station
            ? `Distances from ${station.name} until your location is shared`
            : "Assign a station to see distances"
        }
      />

      <div className="flex gap-1.5">
        {[
          { key: "all", label: "All" },
          { key: "high", label: "High risk" },
          { key: "complaints", label: "Open complaints" },
          { key: "due", label: "Inspection due" },
        ].map((tab) => (
          <Link
            key={tab.key}
            href={`/officer/nearby?filter=${tab.key}`}
            className={`rounded-card border px-2.5 py-1 text-[11px] ${
              filter === tab.key
                ? "border-brand bg-brand-soft/40 text-brand"
                : "border-cmd-border text-cmd-muted"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      <NearbyList pandals={nearby} filter={filter} />
    </div>
  );
}
