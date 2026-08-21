import type { Metadata } from "next";
import { requireCapability } from "@/lib/auth/rbac";
import { getMapPayload } from "@/lib/services/map";
import { CommandMap } from "@/components/map/command-map";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Live GIS Map" };
export const dynamic = "force-dynamic";

export default async function MapPage() {
  const user = await requireCapability("VIEW_ALL_PANDALS");
  const data = await getMapPayload(user);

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
