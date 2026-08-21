/**
 * Map contracts shared by the server data layer and the client map component.
 *
 * This module must stay free of database imports: the client bundle imports it,
 * and pulling in `@/lib/db` would drag the native SQLite driver into the browser.
 */

export type MarkerState =
  | "COMPLAINT_ACTIVE"
  | "HIGH_RISK"
  | "INSPECTION_DUE"
  | "EXPIRED"
  | "PENDING"
  | "APPROVED";

export type PandalMarker = {
  id: string;
  code: string;
  name: string;
  lat: number;
  lng: number;
  status: string;
  riskScore: number;
  riskLevel: string;
  ward: string;
  policeStation: string | null;
  openComplaints: number;
  lastInspectionAt: string | null;
  inspectionDue: boolean;
  locationMismatch: boolean;
  state: MarkerState;
};

export type MapLayerFeature = {
  id: string;
  type: string;
  name: string;
  lat: number;
  lng: number;
  detail?: string;
  severity?: string;
  status?: string;
};

export type MapPayload = {
  pandals: PandalMarker[];
  complaints: Array<{
    id: string;
    code: string;
    lat: number;
    lng: number;
    category: string;
    priority: string;
    status: string;
  }>;
  traffic: MapLayerFeature[];
  resources: MapLayerFeature[];
  incidents: MapLayerFeature[];
  routes: Array<{ id: string; code: string; coordinates: [number, number][] }>;
};

export const MARKER_COLOURS: Record<MarkerState, string> = {
  COMPLAINT_ACTIVE: "#ef4444",
  HIGH_RISK: "#f97316",
  INSPECTION_DUE: "#f59e0b",
  EXPIRED: "#64748b",
  PENDING: "#38bdf8",
  APPROVED: "#22c55e",
};

export const MARKER_LABELS: Record<MarkerState, string> = {
  COMPLAINT_ACTIVE: "Complaint active",
  HIGH_RISK: "High risk",
  INSPECTION_DUE: "Inspection due",
  EXPIRED: "Expired / suspended",
  PENDING: "Pending approval",
  APPROVED: "Approved & clear",
};

/** Precedence: the most operationally urgent condition wins the marker colour. */
export function deriveMarkerState(input: {
  status: string;
  riskLevel: string;
  openComplaints: number;
  inspectionDue: boolean;
}): MarkerState {
  if (input.status === "EXPIRED" || input.status === "SUSPENDED")
    return "EXPIRED";
  if (input.status === "PENDING" || input.status === "DRAFT") return "PENDING";
  if (input.openComplaints > 0) return "COMPLAINT_ACTIVE";
  if (input.riskLevel === "HIGH") return "HIGH_RISK";
  if (input.inspectionDue) return "INSPECTION_DUE";
  return "APPROVED";
}
