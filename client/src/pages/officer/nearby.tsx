import { Link, useSearchParams } from "react-router-dom";
import { NearbyList } from "@/components/field/nearby-list";
import { PageHeader } from "@/components/ui";
import { PageError, PageLoading } from "@/components/page-state";
import { useApi, useGeolocation, useTitle } from "@/lib/hooks";
import { query as toQuery } from "@/lib/api";
import type { FieldHome } from "@/lib/types";

export default function NearbyPage() {
  useTitle("Nearby Pandals");
  const filter = useSearchParams()[0].get("filter") ?? "all";
  const { position } = useGeolocation();

  const { data, loading, error, reload } = useApi<FieldHome>(
    `/field/home${toQuery({ lat: position?.lat, lng: position?.lng })}`,
  );

  if (loading) return <PageLoading />;
  if (error || !data) {
    return <PageError message={error ?? "Field data unavailable"} onRetry={reload} />;
  }

  const { nearby, station } = data;

  return (
    <div className="space-y-3">
      <PageHeader
        title="Nearby Pandals"
        subtitle={
          position
            ? "Distances from your current location"
            : station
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
            to={`/officer/nearby?filter=${tab.key}`}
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
