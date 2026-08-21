/**
 * Demo dataset for G-PANDAL 360 — the reference rows, the twenty pandals and
 * the text banks the seeder draws from. Split out from seed.ts so the seeding
 * logic stays readable.
 */

export const DEPARTMENTS = [
  { code: "POLICE", name: "Police Department", contactPhone: "08182-222100" },
  { code: "FIRE", name: "Fire & Emergency Services", contactPhone: "08182-222101" },
  { code: "ELECTRICAL", name: "MESCOM Electrical Safety", contactPhone: "08182-222102" },
  { code: "TRAFFIC", name: "Traffic Police", contactPhone: "08182-222103" },
  { code: "MUNICIPALITY", name: "City Corporation", contactPhone: "08182-222104" },
];

export const POLICE_STATIONS = [
  { code: "PS-DDP", name: "Doddapet Police Station", ward: "Gandhi Bazaar", zone: "Central", latitude: 13.9302, longitude: 75.5701, contactPhone: "08182-261100" },
  { code: "PS-KTE", name: "Kote Police Station", ward: "Durgigudi", zone: "Central", latitude: 13.9256, longitude: 75.5644, contactPhone: "08182-261200" },
  { code: "PS-TNG", name: "Tunga Nagar Police Station", ward: "Vidyanagar", zone: "North", latitude: 13.9412, longitude: 75.5738, contactPhone: "08182-261300" },
  { code: "PS-VNB", name: "Vinoba Nagar Police Station", ward: "Vinoba Nagar", zone: "South", latitude: 13.9188, longitude: 75.5589, contactPhone: "08182-261400" },
];

export const EMERGENCY_RESOURCES = [
  { code: "RES-WC-01", name: "Gandhi Bazaar Public Toilet", type: "TOILET", latitude: 13.9295, longitude: 75.5688, ward: "Gandhi Bazaar", contactPhone: null },
  { code: "RES-WC-02", name: "Nehru Road Sulabh Complex", type: "TOILET", latitude: 13.9271, longitude: 75.5719, ward: "Nehru Road", contactPhone: null },
  { code: "RES-WC-03", name: "Durgigudi Ghat Toilet Block", type: "TOILET", latitude: 13.9259, longitude: 75.5651, ward: "Durgigudi", contactPhone: null },
  { code: "RES-WC-04", name: "Vidyanagar Bus Stand Toilet", type: "TOILET", latitude: 13.9418, longitude: 75.5744, ward: "Vidyanagar", contactPhone: null },
  { code: "RES-DW-01", name: "Gandhi Bazaar Water Point", type: "DRINKING_WATER", latitude: 13.9299, longitude: 75.5693, ward: "Gandhi Bazaar", contactPhone: null },
  { code: "RES-DW-02", name: "Tunga Ghat Water Point", type: "DRINKING_WATER", latitude: 13.9364, longitude: 75.5619, ward: "Vidyanagar", contactPhone: null },
  { code: "RES-PS-01", name: "Doddapet Police Station", type: "POLICE_STATION", latitude: 13.9302, longitude: 75.5701, ward: "Gandhi Bazaar", contactPhone: "100" },
  { code: "RES-PS-02", name: "Kote Police Station", type: "POLICE_STATION", latitude: 13.9256, longitude: 75.5644, ward: "Durgigudi", contactPhone: "100" },
  { code: "RES-PS-03", name: "Tunga Nagar Police Station", type: "POLICE_STATION", latitude: 13.9412, longitude: 75.5738, ward: "Vidyanagar", contactPhone: "100" },
  { code: "RES-PS-04", name: "Vinoba Nagar Police Station", type: "POLICE_STATION", latitude: 13.9188, longitude: 75.5589, ward: "Vinoba Nagar", contactPhone: "100" },
  { code: "RES-PK-01", name: "Gandhi Bazaar Festival Picket", type: "POLICE_PICKET", latitude: 13.9318, longitude: 75.5684, ward: "Gandhi Bazaar", capacity: 12 },
  { code: "RES-PK-02", name: "Nehru Road Picket", type: "POLICE_PICKET", latitude: 13.9281, longitude: 75.5712, ward: "Nehru Road", capacity: 8 },
  { code: "RES-PK-03", name: "Sagar Road Picket", type: "POLICE_PICKET", latitude: 13.9455, longitude: 75.5661, ward: "Sagar Road", capacity: 8 },
  { code: "RES-FS-01", name: "Shivamogga Fire Station", type: "FIRE_STATION", latitude: 13.9271, longitude: 75.5731, ward: "Nehru Road", contactPhone: "101" },
  { code: "RES-FS-02", name: "Vidyanagar Fire Sub-Station", type: "FIRE_STATION", latitude: 13.9448, longitude: 75.5789, ward: "Vidyanagar", contactPhone: "101" },
  { code: "RES-HP-01", name: "McGann District Hospital", type: "HOSPITAL", latitude: 13.9284, longitude: 75.5668, ward: "Durgigudi", contactPhone: "108", capacity: 400 },
  { code: "RES-HP-02", name: "Sarji Hospital", type: "HOSPITAL", latitude: 13.9366, longitude: 75.5712, ward: "Balaraj Urs Road", contactPhone: "108", capacity: 150 },
  { code: "RES-AM-01", name: "108 Ambulance Post — Gandhi Bazaar", type: "AMBULANCE", latitude: 13.9309, longitude: 75.5679, ward: "Gandhi Bazaar", capacity: 2 },
  { code: "RES-AM-02", name: "108 Ambulance Post — Sagar Road", type: "AMBULANCE", latitude: 13.9441, longitude: 75.5652, ward: "Sagar Road", capacity: 2 },
  { code: "RES-CR-01", name: "District Festival Control Room", type: "CONTROL_ROOM", latitude: 13.9299, longitude: 75.568, ward: "Gandhi Bazaar", contactPhone: "112" },
  { code: "RES-MC-01", name: "Medical Camp — Kote Circle", type: "MEDICAL_CAMP", latitude: 13.9262, longitude: 75.5651, ward: "Durgigudi", capacity: 30 },
  { code: "RES-PR-01", name: "Municipal Parking — Gandhi Bazaar", type: "PARKING", latitude: 13.9325, longitude: 75.5668, ward: "Gandhi Bazaar", capacity: 120 },
  { code: "RES-PR-02", name: "Open Parking — Nehru Maidan", type: "PARKING", latitude: 13.9276, longitude: 75.5698, ward: "Nehru Road", capacity: 200 },
  { code: "RES-PR-03", name: "Parking — Vinoba Nagar Ground", type: "PARKING", latitude: 13.9179, longitude: 75.5602, ward: "Vinoba Nagar", capacity: 90 },
];

// ---------------------------------------------------------------------------
// The 20 demo pandals
// ---------------------------------------------------------------------------

export type PandalSeed = {
  name: string;
  org: string;
  orgType: string;
  /** Defaults to Shivamogga; the extra cities exist so the landing-page city
   *  selector has something real to switch between. */
  city?: string;
  ward: string;
  ps: string;
  beat: string;
  lat: number;
  lng: number;
  address: string;
  landmark: string;
  roadType: string;
  accessWidthM: number;
  sensitive: boolean;
  footfall: number;
  volunteers: number;
  sizeSqm: number;
  idolFt: number;
  extinguishers: number;
  fireNoc: boolean;
  loadKw: number;
  contractor: boolean;
  exits: number;
  cctv: number;
  firstAid: boolean;
  sound: boolean;
  /** Lifecycle the seeded pandal should end up in. */
  outcome:
    | "ACTIVE"
    | "APPROVED"
    | "PENDING"
    | "DRAFT"
    | "EXPIRED"
    | "SUSPENDED"
    | "REJECTED";
};

export const PANDALS: PandalSeed[] = [
  {
    name: "Shri Ganesh Utsav Mandal, Gandhi Bazaar",
    org: "Gandhi Bazaar Ganesh Utsav Samithi", orgType: "MANDAL",
    ward: "Gandhi Bazaar", ps: "PS-DDP", beat: "GB-01",
    lat: 13.9312, lng: 75.5673, address: "Gandhi Bazaar Main Road, near Clock Tower",
    landmark: "Opposite Clock Tower", roadType: "MAIN_ROAD", accessWidthM: 9, sensitive: false,
    footfall: 22000, volunteers: 38, sizeSqm: 420, idolFt: 18,
    extinguishers: 8, fireNoc: true, loadKw: 42, contractor: true, exits: 4, cctv: 6,
    firstAid: true, sound: true, outcome: "ACTIVE",
  },
  {
    name: "Kote Ganapathi Seva Trust",
    org: "Kote Ganapathi Seva Trust", orgType: "TRUST",
    ward: "Durgigudi", ps: "PS-KTE", beat: "KT-02",
    lat: 13.9259, lng: 75.5648, address: "Kote Circle, Durgigudi Main Road",
    landmark: "Beside Kote Anjaneya Temple", roadType: "JUNCTION", accessWidthM: 6, sensitive: true,
    footfall: 15000, volunteers: 22, sizeSqm: 300, idolFt: 15,
    extinguishers: 3, fireNoc: true, loadKw: 30, contractor: true, exits: 2, cctv: 4,
    firstAid: true, sound: true, outcome: "ACTIVE",
  },
  {
    name: "Vinoba Nagar Yuvaka Sangha",
    org: "Vinoba Nagar Yuvaka Sangha", orgType: "SOCIETY",
    ward: "Vinoba Nagar", ps: "PS-VNB", beat: "VN-01",
    lat: 13.9191, lng: 75.5594, address: "2nd Cross, Vinoba Nagar",
    landmark: "Near Community Hall", roadType: "INTERNAL_ROAD", accessWidthM: 5.5, sensitive: false,
    footfall: 4500, volunteers: 14, sizeSqm: 160, idolFt: 9,
    extinguishers: 2, fireNoc: true, loadKw: 12, contractor: true, exits: 2, cctv: 2,
    firstAid: true, sound: true, outcome: "ACTIVE",
  },
  {
    name: "Sagar Road Sarvajanika Ganeshotsava",
    org: "Sagar Road Vyapari Sangha", orgType: "MANDAL",
    ward: "Sagar Road", ps: "PS-TNG", beat: "SR-03",
    lat: 13.9448, lng: 75.5657, address: "Sagar Road, near BH Road Junction",
    landmark: "Next to Bus Stand", roadType: "MAIN_ROAD", accessWidthM: 8, sensitive: false,
    footfall: 18000, volunteers: 12, sizeSqm: 380, idolFt: 16,
    extinguishers: 2, fireNoc: false, loadKw: 38, contractor: false, exits: 1, cctv: 0,
    firstAid: false, sound: true, outcome: "ACTIVE",
  },
  {
    name: "Nehru Road Ganesh Mandali",
    org: "Nehru Road Ganesh Mandali", orgType: "MANDAL",
    ward: "Nehru Road", ps: "PS-DDP", beat: "NR-01",
    lat: 13.9279, lng: 75.5706, address: "Nehru Road, near Maidan",
    landmark: "Nehru Maidan Corner", roadType: "MAIN_ROAD", accessWidthM: 10, sensitive: false,
    footfall: 12000, volunteers: 26, sizeSqm: 280, idolFt: 14,
    extinguishers: 4, fireNoc: true, loadKw: 28, contractor: true, exits: 3, cctv: 4,
    firstAid: true, sound: true, outcome: "ACTIVE",
  },
  {
    name: "Vidyanagar Ganeshotsava Samithi",
    org: "Vidyanagar Residents Association", orgType: "RESIDENT_ASSOCIATION",
    ward: "Vidyanagar", ps: "PS-TNG", beat: "VD-02",
    lat: 13.9418, lng: 75.5744, address: "Vidyanagar 4th Main",
    landmark: "Park Entrance", roadType: "OPEN_GROUND", accessWidthM: 12, sensitive: false,
    footfall: 3000, volunteers: 16, sizeSqm: 200, idolFt: 8,
    extinguishers: 3, fireNoc: true, loadKw: 10, contractor: true, exits: 3, cctv: 2,
    firstAid: true, sound: false, outcome: "ACTIVE",
  },
  {
    name: "Balaraj Urs Road Ganesh Utsav",
    org: "Balaraj Urs Road Vyapari Balaga", orgType: "MANDAL",
    ward: "Balaraj Urs Road", ps: "PS-DDP", beat: "BU-01",
    lat: 13.9361, lng: 75.5718, address: "Balaraj Urs Road, near Market",
    landmark: "Opposite Vegetable Market", roadType: "MAIN_ROAD", accessWidthM: 7, sensitive: false,
    footfall: 16000, volunteers: 20, sizeSqm: 320, idolFt: 15,
    extinguishers: 4, fireNoc: true, loadKw: 34, contractor: true, exits: 2, cctv: 3,
    firstAid: true, sound: true, outcome: "ACTIVE",
  },
  {
    name: "Ashoka Road Ganesha Balaga",
    org: "Ashoka Road Ganesha Balaga", orgType: "SOCIETY",
    ward: "Ashoka Road", ps: "PS-KTE", beat: "AR-02",
    lat: 13.9233, lng: 75.5619, address: "Ashoka Road 1st Cross",
    landmark: "Near Government School", roadType: "NARROW_LANE", accessWidthM: 3.2, sensitive: false,
    footfall: 6000, volunteers: 9, sizeSqm: 140, idolFt: 11,
    extinguishers: 1, fireNoc: false, loadKw: 18, contractor: false, exits: 1, cctv: 0,
    firstAid: false, sound: true, outcome: "ACTIVE",
  },
  {
    name: "Jayanagar Ganesh Seva Samithi",
    org: "Jayanagar Ganesh Seva Samithi", orgType: "MANDAL",
    ward: "Jayanagar", ps: "PS-VNB", beat: "JN-01",
    lat: 13.9152, lng: 75.5631, address: "Jayanagar 3rd Main",
    landmark: "Near Water Tank", roadType: "INTERNAL_ROAD", accessWidthM: 6, sensitive: false,
    footfall: 5200, volunteers: 15, sizeSqm: 180, idolFt: 10,
    extinguishers: 2, fireNoc: true, loadKw: 14, contractor: true, exits: 2, cctv: 1,
    firstAid: true, sound: true, outcome: "ACTIVE",
  },
  {
    name: "Shivappa Nayaka Nagar Utsav Mandal",
    org: "Shivappa Nayaka Nagar Mandal", orgType: "MANDAL",
    ward: "Shivappa Nayaka Nagar", ps: "PS-TNG", beat: "SN-01",
    lat: 13.9394, lng: 75.5801, address: "Shivappa Nayaka Nagar Main Road",
    landmark: "Near Temple Circle", roadType: "JUNCTION", accessWidthM: 5, sensitive: false,
    footfall: 9000, volunteers: 11, sizeSqm: 240, idolFt: 13,
    extinguishers: 2, fireNoc: true, loadKw: 26, contractor: false, exits: 2, cctv: 1,
    firstAid: false, sound: true, outcome: "ACTIVE",
  },
  {
    name: "Durgigudi Sarvajanika Ganeshotsava",
    org: "Durgigudi Ganeshotsava Samithi", orgType: "MANDAL",
    ward: "Durgigudi", ps: "PS-KTE", beat: "DG-01",
    lat: 13.9247, lng: 75.5672, address: "Durgigudi Main Road",
    landmark: "Beside Durgamba Temple", roadType: "MAIN_ROAD", accessWidthM: 6.5, sensitive: true,
    footfall: 20000, volunteers: 30, sizeSqm: 400, idolFt: 17,
    extinguishers: 6, fireNoc: true, loadKw: 40, contractor: true, exits: 3, cctv: 5,
    firstAid: true, sound: true, outcome: "ACTIVE",
  },
  {
    name: "Tunga Nagar Ganesh Mandal",
    org: "Tunga Nagar Welfare Association", orgType: "RESIDENT_ASSOCIATION",
    ward: "Vidyanagar", ps: "PS-TNG", beat: "TN-01",
    lat: 13.9435, lng: 75.5772, address: "Tunga Nagar 2nd Cross",
    landmark: "Near Tunga Bridge Approach", roadType: "INTERNAL_ROAD", accessWidthM: 5, sensitive: false,
    footfall: 3800, volunteers: 12, sizeSqm: 150, idolFt: 9,
    extinguishers: 2, fireNoc: true, loadKw: 11, contractor: true, exits: 2, cctv: 2,
    firstAid: true, sound: false, outcome: "APPROVED",
  },
  {
    name: "Gopala Gowda Extension Ganeshotsava",
    org: "Gopala Gowda Extension Samithi", orgType: "SOCIETY",
    ward: "Balaraj Urs Road", ps: "PS-DDP", beat: "BU-02",
    lat: 13.9344, lng: 75.5745, address: "Gopala Gowda Extension, 5th Cross",
    landmark: "Near Post Office", roadType: "INTERNAL_ROAD", accessWidthM: 5.5, sensitive: false,
    footfall: 4200, volunteers: 10, sizeSqm: 170, idolFt: 10,
    extinguishers: 2, fireNoc: true, loadKw: 15, contractor: true, exits: 2, cctv: 1,
    firstAid: true, sound: true, outcome: "APPROVED",
  },
  {
    name: "Ragigudda Ganesh Utsav Samithi",
    org: "Ragigudda Ganesh Utsav Samithi", orgType: "MANDAL",
    ward: "Vinoba Nagar", ps: "PS-VNB", beat: "VN-03",
    lat: 13.9166, lng: 75.5561, address: "Ragigudda Circle",
    landmark: "Near Ragigudda Park", roadType: "JUNCTION", accessWidthM: 7, sensitive: false,
    footfall: 11000, volunteers: 18, sizeSqm: 260, idolFt: 12,
    extinguishers: 3, fireNoc: true, loadKw: 24, contractor: true, exits: 2, cctv: 2,
    firstAid: true, sound: true, outcome: "PENDING",
  },
  {
    name: "Basaveshwara Nagar Ganesh Mandal",
    org: "Basaveshwara Nagar Yuva Balaga", orgType: "SOCIETY",
    ward: "Jayanagar", ps: "PS-VNB", beat: "JN-02",
    lat: 13.9138, lng: 75.5677, address: "Basaveshwara Nagar 2nd Main",
    landmark: "Near Bus Stop", roadType: "NARROW_LANE", accessWidthM: 3.5, sensitive: false,
    footfall: 7500, volunteers: 8, sizeSqm: 190, idolFt: 12,
    extinguishers: 1, fireNoc: false, loadKw: 22, contractor: false, exits: 1, cctv: 0,
    firstAid: false, sound: true, outcome: "PENDING",
  },
  {
    name: "Millat Nagar Sarvajanika Ganeshotsava",
    org: "Millat Nagar Citizens Forum", orgType: "RESIDENT_ASSOCIATION",
    ward: "Nehru Road", ps: "PS-DDP", beat: "NR-03",
    lat: 13.9294, lng: 75.5738, address: "Millat Nagar Main Road",
    landmark: "Near Community Centre", roadType: "INTERNAL_ROAD", accessWidthM: 6, sensitive: true,
    footfall: 5000, volunteers: 14, sizeSqm: 180, idolFt: 10,
    extinguishers: 3, fireNoc: true, loadKw: 16, contractor: true, exits: 2, cctv: 2,
    firstAid: true, sound: true, outcome: "PENDING",
  },
  {
    name: "Seegehatti Ganesh Mandal",
    org: "Seegehatti Grama Samithi", orgType: "SOCIETY",
    ward: "Sagar Road", ps: "PS-TNG", beat: "SR-05",
    lat: 13.9502, lng: 75.5612, address: "Seegehatti Cross, Sagar Road",
    landmark: "Near Petrol Bunk", roadType: "MAIN_ROAD", accessWidthM: 8, sensitive: false,
    footfall: 6500, volunteers: 10, sizeSqm: 200, idolFt: 11,
    extinguishers: 2, fireNoc: false, loadKw: 20, contractor: false, exits: 2, cctv: 0,
    firstAid: false, sound: true, outcome: "PENDING",
  },
  {
    name: "Hosamane Ganesh Utsav",
    org: "Hosamane Ganesh Utsav Samithi", orgType: "MANDAL",
    ward: "Ashoka Road", ps: "PS-KTE", beat: "AR-04",
    lat: 13.9209, lng: 75.5588, address: "Hosamane Extension, 1st Main",
    landmark: "Near School Ground", roadType: "OPEN_GROUND", accessWidthM: 10, sensitive: false,
    footfall: 2500, volunteers: 8, sizeSqm: 120, idolFt: 7,
    extinguishers: 2, fireNoc: false, loadKw: 8, contractor: false, exits: 2, cctv: 0,
    firstAid: false, sound: false, outcome: "DRAFT",
  },
  {
    name: "Old Town Ganeshotsava Mandali",
    org: "Old Town Ganeshotsava Mandali", orgType: "MANDAL",
    ward: "Durgigudi", ps: "PS-KTE", beat: "DG-03",
    lat: 13.9224, lng: 75.5663, address: "Old Town, Kote Road",
    landmark: "Near Fort Wall", roadType: "NARROW_LANE", accessWidthM: 2.8, sensitive: true,
    footfall: 8000, volunteers: 7, sizeSqm: 150, idolFt: 12,
    extinguishers: 1, fireNoc: false, loadKw: 19, contractor: false, exits: 1, cctv: 0,
    firstAid: false, sound: true, outcome: "EXPIRED",
  },
  // --- Bengaluru & Mysuru: a small set so the city selector is meaningful ---
  {
    name: "Basavanagudi Sarvajanika Ganeshotsava",
    org: "Basavanagudi Utsav Samithi", orgType: "MANDAL",
    city: "Bengaluru", ward: "Basavanagudi", ps: "PS-DDP", beat: "BG-01",
    lat: 12.9422, lng: 77.5738, address: "Bull Temple Road, Basavanagudi",
    landmark: "Near Bull Temple", roadType: "MAIN_ROAD", accessWidthM: 9, sensitive: false,
    footfall: 24000, volunteers: 40, sizeSqm: 450, idolFt: 19,
    extinguishers: 8, fireNoc: true, loadKw: 45, contractor: true, exits: 4, cctv: 8,
    firstAid: true, sound: true, outcome: "ACTIVE",
  },
  {
    name: "Malleshwaram Ganesha Seva Samithi",
    org: "Malleshwaram Seva Samithi", orgType: "TRUST",
    city: "Bengaluru", ward: "Malleshwaram", ps: "PS-TNG", beat: "ML-02",
    lat: 13.0035, lng: 77.5709, address: "8th Cross, Malleshwaram",
    landmark: "Near Sampige Road", roadType: "INTERNAL_ROAD", accessWidthM: 6, sensitive: false,
    footfall: 9000, volunteers: 20, sizeSqm: 250, idolFt: 12,
    extinguishers: 4, fireNoc: true, loadKw: 22, contractor: true, exits: 3, cctv: 3,
    firstAid: true, sound: true, outcome: "ACTIVE",
  },
  {
    name: "Jayanagar 4th Block Ganesh Mandal",
    org: "Jayanagar 4th Block Association", orgType: "RESIDENT_ASSOCIATION",
    city: "Bengaluru", ward: "Jayanagar", ps: "PS-VNB", beat: "JY-01",
    lat: 12.9250, lng: 77.5938, address: "4th Block, Jayanagar",
    landmark: "Near the shopping complex", roadType: "OPEN_GROUND", accessWidthM: 12, sensitive: false,
    footfall: 5000, volunteers: 18, sizeSqm: 200, idolFt: 10,
    extinguishers: 3, fireNoc: true, loadKw: 14, contractor: true, exits: 3, cctv: 2,
    firstAid: true, sound: false, outcome: "ACTIVE",
  },
  {
    name: "Devaraja Mohalla Ganeshotsava",
    org: "Devaraja Mohalla Samithi", orgType: "MANDAL",
    city: "Mysuru", ward: "Devaraja Mohalla", ps: "PS-KTE", beat: "DM-01",
    lat: 12.3072, lng: 76.6520, address: "Devaraja Mohalla, near the market",
    landmark: "Opposite Devaraja Market", roadType: "MAIN_ROAD", accessWidthM: 7, sensitive: false,
    footfall: 14000, volunteers: 24, sizeSqm: 320, idolFt: 15,
    extinguishers: 5, fireNoc: true, loadKw: 30, contractor: true, exits: 3, cctv: 4,
    firstAid: true, sound: true, outcome: "ACTIVE",
  },
  {
    name: "Kuvempunagar Ganesha Balaga",
    org: "Kuvempunagar Yuva Balaga", orgType: "SOCIETY",
    city: "Mysuru", ward: "Kuvempunagar", ps: "PS-VNB", beat: "KN-03",
    lat: 12.2825, lng: 76.6183, address: "Kuvempunagar 'M' Block",
    landmark: "Near the park", roadType: "INTERNAL_ROAD", accessWidthM: 5.5, sensitive: false,
    footfall: 4200, volunteers: 12, sizeSqm: 160, idolFt: 9,
    extinguishers: 2, fireNoc: true, loadKw: 12, contractor: true, exits: 2, cctv: 1,
    firstAid: true, sound: true, outcome: "ACTIVE",
  },
  {
    name: "Meenakshi Nagar Ganesh Balaga",
    org: "Meenakshi Nagar Balaga", orgType: "SOCIETY",
    ward: "Shivappa Nayaka Nagar", ps: "PS-TNG", beat: "SN-04",
    lat: 13.9376, lng: 75.5832, address: "Meenakshi Nagar 3rd Cross",
    landmark: "Near Water Tank", roadType: "INTERNAL_ROAD", accessWidthM: 4.5, sensitive: false,
    footfall: 4000, volunteers: 6, sizeSqm: 140, idolFt: 9,
    extinguishers: 1, fireNoc: false, loadKw: 13, contractor: false, exits: 1, cctv: 0,
    firstAid: false, sound: true, outcome: "SUSPENDED",
  },
];

// ---------------------------------------------------------------------------
// Inspection checklist template (mirrors src/lib/services/inspection.ts)
// ---------------------------------------------------------------------------

export const CHECKLIST = [
  { category: "PERMISSION", code: "PERM_DISPLAYED", label: "Permission certificate displayed at pandal" },
  { category: "PERMISSION", code: "PERM_VALID", label: "Permission valid for current date" },
  { category: "PERMISSION", code: "QR_WORKING", label: "QR code present and scanning correctly" },
  { category: "PERMISSION", code: "LOCATION_MATCH", label: "Physical location matches approved location" },
  { category: "FIRE", code: "FIRE_EXTINGUISHERS", label: "Fire extinguishers present, charged and accessible" },
  { category: "FIRE", code: "FIRE_ACCESS", label: "Fire tender access route kept clear" },
  { category: "FIRE", code: "EXIT_CLEAR", label: "Emergency exits marked and unobstructed" },
  { category: "ELECTRICAL", code: "WIRING_SAFE", label: "Wiring insulated, no temporary joints" },
  { category: "ELECTRICAL", code: "DB_PROTECTED", label: "Distribution board covered and earthed" },
  { category: "ELECTRICAL", code: "NO_EXPOSED_HAZARD", label: "No exposed live conductors in public area" },
  { category: "CROWD", code: "ENTRY_EXIT", label: "Separate entry and exit maintained" },
  { category: "CROWD", code: "QUEUE_CONTROL", label: "Queue barricading adequate" },
  { category: "CROWD", code: "VOLUNTEERS", label: "Volunteers present and identifiable" },
  { category: "TRAFFIC", code: "PARKING", label: "Parking arrangement as per plan" },
  { category: "TRAFFIC", code: "ROAD_CLEARANCE", label: "Carriageway clearance maintained" },
  { category: "TRAFFIC", code: "EMERGENCY_CORRIDOR", label: "Emergency corridor kept open" },
];

// ---------------------------------------------------------------------------
// Complaint text bank
// ---------------------------------------------------------------------------

export const COMPLAINT_BANK: Record<string, string[]> = {
  NOISE: [
    "Loudspeakers are running well past the permitted hour, children in the building cannot sleep.",
    "DJ system volume is extremely high, windows are vibrating in the next street.",
    "Sound system started before 9 AM despite the restriction.",
  ],
  TRAFFIC: [
    "Vehicles parked on both sides of the road, ambulances cannot pass.",
    "Complete jam at the junction because of pandal visitors parking on the carriageway.",
    "Two-wheelers parked on the footpath, pedestrians forced onto the road.",
  ],
  FIRE_SAFETY: [
    "Decoration cloth is hanging directly over the electrical lighting.",
    "Fire extinguisher at the pandal appears to be expired and there is no one to operate it.",
    "The only exit from the pandal is blocked by a food stall.",
  ],
  ELECTRICAL: [
    "Open wire joints near the entrance, children can reach them.",
    "Distribution box is open and standing in water after the rain.",
    "Sparking observed from the temporary connection pole.",
  ],
  SANITATION: [
    "Garbage from the prasadam counter has not been cleared for two days.",
    "No dustbins near the pandal, waste spilling onto the road.",
    "Toilet facility is not being cleaned, foul smell across the street.",
  ],
  EMERGENCY: [
    "Crowd surge at the entrance, several people have fallen.",
    "Smoke seen coming from the decoration near the stage.",
  ],
  MISSING_PERSON: [
    "Elderly man separated from family near the pandal, wearing white shirt and dhoti.",
    "Child aged about 6 missing from the queue area for the last 20 minutes.",
  ],
  OTHER: [
    "Volunteers are collecting donations forcibly from passers-by.",
    "Stage banner is leaning dangerously towards the road.",
  ],
};
