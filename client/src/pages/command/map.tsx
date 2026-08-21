import { CommandMap } from "@/components/map/command-map";
import { PageHeader } from "@/components/ui";
import { PageError, PageLoading } from "@/components/page-state";
import { useApi, useTitle } from "@/lib/hooks";
import type { MapPayload } from "@/lib/map-types";

export default function MapPage() {
  useTitle("Live GIS Map");
  const { data, loading, error, reload } = useApi<MapPayload>("/command/map");

  if (loading) return <PageLoading label="Loading map layers…" />;
  if (error || !data) return <PageError message={error ?? "Map unavailable"} onRetry={reload} />;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Live GIS Command Map"
        subtitle={`${data.pandals.length} pandals · ${data.complaints.length} complaints · ${data.traffic.length} traffic controls · ${data.resources.length} resources · ${data.incidents.length} live incidents`}
      />
      <CommandMap
        data={data}
        height="calc(100vh - 190px)"
        initialLayers={["pandals", "complaints", "traffic", "resources", "incidents", "routes"]}
      />
    </div>
  );
}
