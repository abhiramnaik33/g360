/**
 * G-PANDAL 360 — demo dataset.
 *
 * Produces a command centre that is populated and *internally consistent*:
 * every pandal has a real application, real department decisions, a real audit
 * timeline, and a risk score computed by the actual risk engine rather than a
 * hard-coded number. Dates are generated relative to "today" so the console
 * always looks live.
 */

import "dotenv/config";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client";
import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import { randomBytes } from "node:crypto";

const prisma = new PrismaClient({
  adapter: new PrismaBetterSqlite3({
    url: process.env.DATABASE_URL ?? "file:./dev.db",
  }),
});

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
const DEMO_PASSWORD = "Pandal@360";
const YEAR = new Date().getFullYear();

// ---------------------------------------------------------------------------
// Deterministic randomness — reseeding produces the same demo every time.
// ---------------------------------------------------------------------------

let seedState = 20260819;
function rnd(): number {
  seedState = (seedState * 1664525 + 1013904223) % 4294967296;
  return seedState / 4294967296;
}
function pick<T>(items: readonly T[]): T {
  return items[Math.floor(rnd() * items.length)];
}
function int(min: number, max: number): number {
  return Math.floor(rnd() * (max - min + 1)) + min;
}

// ---------------------------------------------------------------------------
// Time helpers — the festival window straddles today.
// ---------------------------------------------------------------------------

const NOW = new Date();
const DAY = 86_400_000;
const HOUR = 3_600_000;

function days(n: number): Date {
  return new Date(NOW.getTime() + n * DAY);
}
function hours(n: number): Date {
  return new Date(NOW.getTime() + n * HOUR);
}
function mins(n: number): Date {
  return new Date(NOW.getTime() + n * 60_000);
}

const FESTIVAL_START = days(-4);
const FESTIVAL_END = days(6);
const IMMERSION_DAYS = [days(4), days(5), days(6)];

// ---------------------------------------------------------------------------
// Reference data
// ---------------------------------------------------------------------------

const DEPARTMENTS = [
  { code: "POLICE", name: "Police Department", contactPhone: "08182-222100" },
  { code: "FIRE", name: "Fire & Emergency Services", contactPhone: "08182-222101" },
  { code: "ELECTRICAL", name: "MESCOM Electrical Safety", contactPhone: "08182-222102" },
  { code: "TRAFFIC", name: "Traffic Police", contactPhone: "08182-222103" },
  { code: "MUNICIPALITY", name: "City Corporation", contactPhone: "08182-222104" },
];

const POLICE_STATIONS = [
  { code: "PS-DDP", name: "Doddapet Police Station", ward: "Gandhi Bazaar", zone: "Central", latitude: 13.9302, longitude: 75.5701, contactPhone: "08182-261100" },
  { code: "PS-KTE", name: "Kote Police Station", ward: "Durgigudi", zone: "Central", latitude: 13.9256, longitude: 75.5644, contactPhone: "08182-261200" },
  { code: "PS-TNG", name: "Tunga Nagar Police Station", ward: "Vidyanagar", zone: "North", latitude: 13.9412, longitude: 75.5738, contactPhone: "08182-261300" },
  { code: "PS-VNB", name: "Vinoba Nagar Police Station", ward: "Vinoba Nagar", zone: "South", latitude: 13.9188, longitude: 75.5589, contactPhone: "08182-261400" },
];

const EMERGENCY_RESOURCES = [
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

type PandalSeed = {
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

const PANDALS: PandalSeed[] = [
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

const CHECKLIST = [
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

const COMPLAINT_BANK: Record<string, string[]> = {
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

// ---------------------------------------------------------------------------
// Seed
// ---------------------------------------------------------------------------

async function clean() {
  // Child-first deletion keeps foreign keys satisfied on SQLite.
  await prisma.feedback.deleteMany();
  await prisma.applicationMessage.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.complaintAction.deleteMany();
  await prisma.complaintEvidence.deleteMany();
  await prisma.complaintAssignment.deleteMany();
  await prisma.inspectionEvidence.deleteMany();
  await prisma.inspectionItem.deleteMany();
  await prisma.safetyInspection.deleteMany();
  await prisma.complaint.deleteMany();
  await prisma.riskScore.deleteMany();
  await prisma.qRIdentity.deleteMany();
  await prisma.immersionPlan.deleteMany();
  await prisma.immersionSlot.deleteMany();
  await prisma.trafficIncident.deleteMany();
  await prisma.trafficPlan.deleteMany();
  await prisma.departmentApproval.deleteMany();
  await prisma.document.deleteMany();
  await prisma.application.deleteMany();
  await prisma.pandalLocation.deleteMany();
  await prisma.pandal.deleteMany();
  await prisma.organisation.deleteMany();
  await prisma.user.deleteMany();
  await prisma.emergencyResource.deleteMany();
  await prisma.policeStation.deleteMany();
  await prisma.department.deleteMany();
  await prisma.slaPolicy.deleteMany();
  await prisma.role.deleteMany();
}

async function main() {
  console.log("Clearing existing data…");
  await clean();

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  // --- Roles --------------------------------------------------------------
  await prisma.role.createMany({
    data: [
      { code: "SUPER_ADMIN", name: "Command Centre", level: 100, description: "Full system access across all stations and departments" },
      { code: "POLICE_OFFICER", name: "Police Station Officer", level: 80, description: "Station-level pandals, approvals, complaints and assignment" },
      { code: "TRAFFIC_OFFICER", name: "Traffic Officer", level: 70, description: "Traffic plans, diversions, parking and immersion routes" },
      { code: "DEPARTMENT_OFFICER", name: "Department Officer", level: 60, description: "Departmental approvals and inspections" },
      { code: "BEAT_OFFICER", name: "Beat Officer", level: 50, description: "Field inspection and complaint response" },
      { code: "ORGANISER", name: "Organiser", level: 10, description: "Own pandal application, operations and immersion" },
    ],
  });

  // --- SLA policy ---------------------------------------------------------
  await prisma.slaPolicy.createMany({
    data: [
      { priority: "EMERGENCY", responseMinutes: 5, escalationMinutes: 5, description: "Life-safety incidents — immediate dispatch" },
      { priority: "HIGH", responseMinutes: 15, escalationMinutes: 15, description: "Fire, electrical and public-safety hazards" },
      { priority: "MEDIUM", responseMinutes: 30, escalationMinutes: 30, description: "Traffic and noise nuisance" },
      { priority: "LOW", responseMinutes: 60, escalationMinutes: 60, description: "Sanitation and general grievances" },
    ],
  });

  // --- Departments & stations --------------------------------------------
  await prisma.department.createMany({ data: DEPARTMENTS });
  await prisma.policeStation.createMany({ data: POLICE_STATIONS });
  await prisma.emergencyResource.createMany({ data: EMERGENCY_RESOURCES });

  const departments = await prisma.department.findMany();
  const deptId = (code: string) => departments.find((d) => d.code === code)!.id;
  const stations = await prisma.policeStation.findMany();
  const stationId = (code: string) => stations.find((s) => s.code === code)!.id;

  // --- Officers -----------------------------------------------------------
  const officerSeeds = [
    { email: "control@gpandal.gov.in", name: "Smt. Anupama Shenoy", role: "SUPER_ADMIN", rank: "Superintendent of Police", badge: "KA-SP-001", dept: "POLICE", ps: null, beat: null, phone: "+919480000001" },
    { email: "psi.doddapet@gpandal.gov.in", name: "Sri Prakash Gowda", role: "POLICE_OFFICER", rank: "Police Sub-Inspector", badge: "KA-PSI-114", dept: "POLICE", ps: "PS-DDP", beat: null, phone: "+919480000002" },
    { email: "psi.kote@gpandal.gov.in", name: "Sri Nagaraj Hegde", role: "POLICE_OFFICER", rank: "Police Sub-Inspector", badge: "KA-PSI-127", dept: "POLICE", ps: "PS-KTE", beat: null, phone: "+919480000003" },
    { email: "pi.tunganagar@gpandal.gov.in", name: "Sri Manjunath Patil", role: "POLICE_OFFICER", rank: "Police Inspector", badge: "KA-PI-042", dept: "POLICE", ps: "PS-TNG", beat: null, phone: "+919480000004" },
    { email: "psi.vinobanagar@gpandal.gov.in", name: "Smt. Rekha Kulkarni", role: "POLICE_OFFICER", rank: "Police Sub-Inspector", badge: "KA-PSI-158", dept: "POLICE", ps: "PS-VNB", beat: null, phone: "+919480000005" },
    { email: "beat.ramesh@gpandal.gov.in", name: "HC Ramesh Naik", role: "BEAT_OFFICER", rank: "Head Constable", badge: "KA-HC-2211", dept: "POLICE", ps: "PS-DDP", beat: "GB-01", phone: "+919480000006" },
    { email: "beat.suresh@gpandal.gov.in", name: "PC Suresh Kumar", role: "BEAT_OFFICER", rank: "Police Constable", badge: "KA-PC-3390", dept: "POLICE", ps: "PS-KTE", beat: "KT-02", phone: "+919480000007" },
    { email: "beat.lakshmi@gpandal.gov.in", name: "WPC Lakshmi Devi", role: "BEAT_OFFICER", rank: "Woman Police Constable", badge: "KA-WPC-1180", dept: "POLICE", ps: "PS-TNG", beat: "SR-03", phone: "+919480000008" },
    { email: "beat.vijay@gpandal.gov.in", name: "HC Vijay Kumar", role: "BEAT_OFFICER", rank: "Head Constable", badge: "KA-HC-2456", dept: "POLICE", ps: "PS-VNB", beat: "VN-01", phone: "+919480000009" },
    { email: "traffic.kiran@gpandal.gov.in", name: "Sri Kiran Bhat", role: "TRAFFIC_OFFICER", rank: "Traffic Inspector", badge: "KA-TI-018", dept: "TRAFFIC", ps: null, beat: null, phone: "+919480000010" },
    { email: "traffic.shobha@gpandal.gov.in", name: "Smt. Shobha Rani", role: "TRAFFIC_OFFICER", rank: "Traffic Sub-Inspector", badge: "KA-TSI-064", dept: "TRAFFIC", ps: null, beat: null, phone: "+919480000011" },
    { email: "fire.mahesh@gpandal.gov.in", name: "Sri Mahesh Acharya", role: "DEPARTMENT_OFFICER", rank: "Station Fire Officer", badge: "KA-FIRE-207", dept: "FIRE", ps: null, beat: null, phone: "+919480000012" },
    { email: "electrical.ravi@gpandal.gov.in", name: "Sri Ravi Shankar", role: "DEPARTMENT_OFFICER", rank: "Assistant Executive Engineer", badge: "MESCOM-AEE-31", dept: "ELECTRICAL", ps: null, beat: null, phone: "+919480000013" },
    { email: "municipal.geetha@gpandal.gov.in", name: "Smt. Geetha Murthy", role: "DEPARTMENT_OFFICER", rank: "Health Inspector", badge: "SMC-HI-77", dept: "MUNICIPALITY", ps: null, beat: null, phone: "+919480000014" },
  ];

  for (const o of officerSeeds) {
    await prisma.user.create({
      data: {
        email: o.email,
        name: o.name,
        phone: o.phone,
        passwordHash,
        role: o.role,
        rank: o.rank,
        badgeNumber: o.badge,
        departmentId: deptId(o.dept),
        policeStationId: o.ps ? stationId(o.ps) : null,
        beat: o.beat,
      },
    });
  }

  const users = await prisma.user.findMany();
  const userByEmail = (email: string) => users.find((u) => u.email === email)!;
  const beatOfficers = users.filter((u) => u.role === "BEAT_OFFICER");
  const policeOfficers = users.filter((u) => u.role === "POLICE_OFFICER");
  const trafficOfficer = userByEmail("traffic.kiran@gpandal.gov.in");
  const fireOfficer = userByEmail("fire.mahesh@gpandal.gov.in");
  const electricalOfficer = userByEmail("electrical.ravi@gpandal.gov.in");
  const municipalOfficer = userByEmail("municipal.geetha@gpandal.gov.in");

  const officerForStation = (psCode: string) =>
    policeOfficers.find((p) => p.policeStationId === stationId(psCode)) ??
    policeOfficers[0];
  const beatForStation = (psCode: string) =>
    beatOfficers.find((b) => b.policeStationId === stationId(psCode)) ??
    beatOfficers[0];

  const approverFor = (deptCode: string, psCode: string) => {
    switch (deptCode) {
      case "POLICE": return officerForStation(psCode);
      case "TRAFFIC": return trafficOfficer;
      case "FIRE": return fireOfficer;
      case "ELECTRICAL": return electricalOfficer;
      default: return municipalOfficer;
    }
  };

  // --- Organisers & organisations ----------------------------------------
  // Organiser accounts are derived from the pandal list so every organisation
  // has a real owner who can sign in and see their own pandal.
  const orgNames = [...new Set(PANDALS.map((p) => p.org))];
  const organisationIdByName = new Map<string, string>();

  const ORGANISER_EMAILS: Record<string, string> = {
    "Gandhi Bazaar Ganesh Utsav Samithi": "organiser.gandhibazaar@gmail.com",
  };

  function organiserEmail(orgName: string, index: number): string {
    if (ORGANISER_EMAILS[orgName]) return ORGANISER_EMAILS[orgName];
    const slug = orgName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "")
      .slice(0, 18);
    return `organiser.${slug}${index}@gmail.com`;
  }

  const PRESIDENT_NAMES = [
    "Sri Basavaraj Patil", "Sri Girish Rao", "Sri Umesh Shetty", "Smt. Sunitha Rao",
    "Sri Harish Gowda", "Sri Chandrashekar M", "Sri Naveen Kumar", "Sri Praveen Achar",
    "Smt. Vidya Hegde", "Sri Santhosh Kumar", "Sri Mohan Das", "Sri Ganesh Prasad",
    "Sri Anil Kumar", "Sri Raghavendra Bhat", "Sri Shivakumar N", "Sri Vinayak Joshi",
    "Sri Dinesh Shetty", "Sri Prashanth Rai", "Sri Kumar Swamy", "Sri Arun Kamath",
  ];

  for (const [index, orgName] of orgNames.entries()) {
    const source = PANDALS.find((p) => p.org === orgName)!;
    const owner = await prisma.user.create({
      data: {
        email: organiserEmail(orgName, index + 1),
        name: PRESIDENT_NAMES[index % PRESIDENT_NAMES.length],
        phone: `+9198450${String(10000 + index).slice(-5)}`,
        passwordHash,
        role: "ORGANISER",
      },
    });

    const organisation = await prisma.organisation.create({
      data: {
        name: orgName,
        registrationNumber: `SHM/REG/${YEAR - int(1, 20)}/${1000 + index}`,
        type: source.orgType,
        establishedYear: YEAR - int(3, 45),
        address: `${source.address}, Shivamogga`,
        ward: source.ward,
        presidentName: owner.name,
        presidentPhone: owner.phone!,
        secretaryName: PRESIDENT_NAMES[(index + 7) % PRESIDENT_NAMES.length],
        secretaryPhone: `+9198460${String(20000 + index).slice(-5)}`,
        email: owner.email,
        ownerUserId: owner.id,
      },
    });
    organisationIdByName.set(orgName, organisation.id);
  }

  console.log(`Created ${orgNames.length} organisers and organisations`);

  // --- Traffic layers -----------------------------------------------------
  const trafficPlans = [
    { title: "Gandhi Bazaar Main Road — Peak Hour Hotspot", type: "HOTSPOT", severity: "HIGH", ward: "Gandhi Bazaar", latitude: 13.9314, longitude: 75.5676, description: "Severe congestion 18:00–22:00 due to pandal footfall and on-street parking.", status: "ACTIVE" },
    { title: "Kote Circle — Junction Hotspot", type: "HOTSPOT", severity: "HIGH", ward: "Durgigudi", latitude: 13.9258, longitude: 75.5649, description: "Four-arm junction saturated during evening aarti.", status: "ACTIVE" },
    { title: "Sagar Road / BH Road — Hotspot", type: "HOTSPOT", severity: "MEDIUM", ward: "Sagar Road", latitude: 13.9446, longitude: 75.5659, description: "Bus stand traffic mixes with pandal visitors.", status: "ACTIVE" },
    { title: "Balaraj Urs Road — Market Hotspot", type: "HOTSPOT", severity: "MEDIUM", ward: "Balaraj Urs Road", latitude: 13.9359, longitude: 75.5716, description: "Market loading bays occupied by visitor vehicles.", status: "ACTIVE" },
    { title: "Clock Tower → Nehru Road Diversion", type: "DIVERSION", severity: "HIGH", ward: "Gandhi Bazaar", latitude: 13.9308, longitude: 75.5688, description: "All four-wheelers diverted via Nehru Road between 17:00 and 23:00.", status: "ACTIVE" },
    { title: "Durgigudi Diversion — Light Vehicles", type: "DIVERSION", severity: "MEDIUM", ward: "Durgigudi", latitude: 13.9251, longitude: 75.5661, description: "Light vehicles routed through Old Town Road during immersion procession.", status: "PLANNED" },
    { title: "Gandhi Bazaar Main Road — One Way", type: "ONE_WAY", severity: "MEDIUM", ward: "Gandhi Bazaar", latitude: 13.932, longitude: 75.5665, description: "One-way north-bound during festival evenings.", status: "ACTIVE" },
    { title: "Kote Road — Road Block", type: "ROAD_BLOCK", severity: "HIGH", ward: "Durgigudi", latitude: 13.9243, longitude: 75.5657, description: "Full closure for pandal frontage; emergency vehicles only.", status: "ACTIVE" },
    { title: "Old Town Lane — Road Block", type: "ROAD_BLOCK", severity: "MEDIUM", ward: "Durgigudi", latitude: 13.9227, longitude: 75.5666, description: "Narrow lane closed to all vehicles during pandal hours.", status: "ACTIVE" },
    { title: "No Parking — Gandhi Bazaar Frontage", type: "NO_PARKING", severity: "HIGH", ward: "Gandhi Bazaar", latitude: 13.9316, longitude: 75.5671, description: "Absolute no-parking 300 m either side of the pandal.", status: "ACTIVE" },
    { title: "No Parking — Kote Circle Approach", type: "NO_PARKING", severity: "MEDIUM", ward: "Durgigudi", latitude: 13.9262, longitude: 75.5641, description: "No parking on both approaches to the junction.", status: "ACTIVE" },
    { title: "Visitor Parking — Nehru Maidan", type: "PARKING", severity: "LOW", ward: "Nehru Road", latitude: 13.9276, longitude: 75.5698, description: "200-vehicle overflow parking with shuttle to Gandhi Bazaar.", status: "ACTIVE" },
    { title: "Visitor Parking — Vinoba Nagar Ground", type: "PARKING", severity: "LOW", ward: "Vinoba Nagar", latitude: 13.9179, longitude: 75.5602, description: "90-vehicle parking for south-zone pandals.", status: "ACTIVE" },
    { title: "Emergency Corridor — Hospital Route", type: "EMERGENCY_CORRIDOR", severity: "HIGH", ward: "Durgigudi", latitude: 13.9288, longitude: 75.5664, description: "Reserved corridor to McGann District Hospital, kept clear at all times.", status: "ACTIVE" },
    { title: "Emergency Corridor — Fire Station Route", type: "EMERGENCY_CORRIDOR", severity: "HIGH", ward: "Nehru Road", latitude: 13.9275, longitude: 75.5724, description: "Fire tender approach to Gandhi Bazaar and Nehru Road pandals.", status: "ACTIVE" },
  ];

  for (const plan of trafficPlans) {
    await prisma.trafficPlan.create({
      data: {
        ...plan,
        activeFrom: FESTIVAL_START,
        activeTo: FESTIVAL_END,
        createdByUserId: trafficOfficer.id,
      },
    });
  }

  // --- Immersion slots ----------------------------------------------------
  const immersionPoints = [
    { name: "Tunga Immersion Point — Gandhi Bazaar Ghat", lat: 13.9367, lng: 75.5615 },
    { name: "Tunga Immersion Point — Old Bridge Ghat", lat: 13.9421, lng: 75.5583 },
    { name: "Municipal Immersion Tank — Vinoba Nagar", lat: 13.9161, lng: 75.5578 },
  ];
  const slotWindows = [
    { start: "08:00", end: "11:00" },
    { start: "11:00", end: "14:00" },
    { start: "16:00", end: "19:00" },
    { start: "19:00", end: "22:00" },
  ];

  let slotCounter = 1;
  for (const day of IMMERSION_DAYS) {
    for (const point of immersionPoints) {
      for (const window of slotWindows) {
        await prisma.immersionSlot.create({
          data: {
            slotCode: `SLOT-${YEAR}-${String(slotCounter++).padStart(3, "0")}`,
            date: day,
            startTime: window.start,
            endTime: window.end,
            immersionPointName: point.name,
            latitude: point.lat,
            longitude: point.lng,
            capacity: 8,
          },
        });
      }
    }
  }
  const slots = await prisma.immersionSlot.findMany({ orderBy: { slotCode: "asc" } });
  console.log(`Created ${slots.length} immersion slots`);

  // --- Pandals ------------------------------------------------------------
  const createdPandals: { id: string; code: string; seed: PandalSeed }[] = [];

  for (const [index, seed] of PANDALS.entries()) {
    const orgId = organisationIdByName.get(seed.org)!;
    const organisation = await prisma.organisation.findUnique({ where: { id: orgId } });
    const ownerId = organisation!.ownerUserId;
    const psId = stationId(seed.ps);
    const stationName = POLICE_STATIONS.find((s) => s.code === seed.ps)!.name;

    const applicationCode = `APP-SHM-${YEAR}-${String(index + 1).padStart(4, "0")}`;
    const pandalCode = `PND-SHM-${YEAR}-${String(index + 1).padStart(4, "0")}`;

    const isDraft = seed.outcome === "DRAFT";
    const isPending = seed.outcome === "PENDING";
    const isRejected = seed.outcome === "REJECTED";
    const isExpired = seed.outcome === "EXPIRED";
    const isSuspended = seed.outcome === "SUSPENDED";
    const isApproved = !isDraft && !isPending && !isRejected;

    const submittedAt = days(-int(14, 22));
    const reviewedAt = new Date(submittedAt.getTime() + int(4, 20) * HOUR);
    const decidedAt = new Date(reviewedAt.getTime() + int(6, 40) * HOUR);

    const pandalStatus = isDraft
      ? "DRAFT"
      : isPending
        ? "PENDING"
        : isRejected
          ? "REJECTED"
          : isExpired
            ? "EXPIRED"
            : isSuspended
              ? "SUSPENDED"
              : seed.outcome === "APPROVED"
                ? "APPROVED"
                : "ACTIVE";

    const pandal = await prisma.pandal.create({
      data: {
        pandalCode,
        name: seed.name,
        organisationId: orgId,
        status: pandalStatus,
        year: YEAR,
        policeStationId: psId,
        festivalStartDate: FESTIVAL_START,
        festivalEndDate: FESTIVAL_END,
        permissionValidFrom: isApproved ? FESTIVAL_START : null,
        permissionValidTo: isApproved
          ? isExpired
            ? days(-1)
            : FESTIVAL_END
          : null,
        expectedDailyFootfall: seed.footfall,
        peakHoursStart: seed.footfall > 8000 ? "18:00" : "19:00",
        peakHoursEnd: "22:00",
        soundSystemUsed: seed.sound,
        soundStartTime: seed.sound ? "09:00" : null,
        soundEndTime: seed.sound ? "22:00" : null,
        volunteerCount: seed.volunteers,
        pandalSizeSqm: seed.sizeSqm,
        idolHeightFt: seed.idolFt,
        fireExtinguishers: seed.extinguishers,
        fireNocNumber: seed.fireNoc ? `FIRE/NOC/${YEAR}/${2000 + index}` : null,
        electricalLoadKw: seed.loadKw,
        electricalContractor: seed.contractor
          ? `M/s ${pick(["Sri Sai", "Tunga", "Shakti", "Vinayaka"])} Electricals (Lic. ${1000 + index})`
          : null,
        emergencyExits: seed.exits,
        cctvCameras: seed.cctv,
        firstAidAvailable: seed.firstAid,
        drinkingWaterAvailable: seed.footfall > 3000,
        toiletsAvailable: seed.footfall > 5000,
        activatedAt: isApproved && !isExpired ? decidedAt : isExpired ? decidedAt : null,
        suspendedAt: isSuspended ? days(-2) : null,
        createdAt: submittedAt,
      },
    });

    await prisma.pandalLocation.create({
      data: {
        pandalId: pandal.id,
        latitude: seed.lat,
        longitude: seed.lng,
        address: `${seed.address}, Shivamogga 577201`,
        landmark: seed.landmark,
        city: seed.city ?? "Shivamogga",
        ward: seed.ward,
        zone: POLICE_STATIONS.find((s) => s.code === seed.ps)!.zone,
        policeStationName: stationName,
        beat: seed.beat,
        roadType: seed.roadType,
        accessWidthM: seed.accessWidthM,
        nearSensitiveLocation: seed.sensitive,
        sensitiveLocationNote: seed.sensitive
          ? "Adjacent to place of worship — coordinate timings with the local peace committee."
          : null,
      },
    });

    const application = await prisma.application.create({
      data: {
        applicationCode,
        pandalId: pandal.id,
        organisationId: orgId,
        submittedByUserId: ownerId,
        status: isDraft
          ? "DRAFT"
          : isPending
            ? "UNDER_REVIEW"
            : isRejected
              ? "REJECTED"
              : "ACTIVATED",
        currentStep: isDraft ? 4 : 8,
        formData: JSON.stringify({ seededFrom: "demo-dataset" }),
        submittedAt: isDraft ? null : submittedAt,
        reviewStartedAt: isDraft ? null : reviewedAt,
        decidedAt: isApproved ? decidedAt : isRejected ? decidedAt : null,
        decisionRemarks: isApproved
          ? "All departmental clearances received. Permission granted subject to conditions."
          : isRejected
            ? "Rejected — site obstructs the emergency corridor."
            : null,
        createdAt: submittedAt,
      },
    });

    // Documents
    const docTypes = isDraft
      ? ["IDENTITY_PROOF", "ORG_REGISTRATION"]
      : ["IDENTITY_PROOF", "ORG_REGISTRATION", "SITE_PLAN", "LAND_PERMISSION", ...(seed.fireNoc ? ["FIRE_NOC"] : []), ...(seed.contractor ? ["ELECTRICAL_CERTIFICATE"] : []), ...(seed.sound ? ["SOUND_PERMISSION"] : [])];
    for (const type of docTypes) {
      await prisma.document.create({
        data: {
          applicationId: application.id,
          pandalId: pandal.id,
          type,
          fileName: `${type.toLowerCase()}-${pandalCode}.pdf`,
          filePath: `/uploads/demo/${type.toLowerCase()}.pdf`,
          mimeType: "application/pdf",
          sizeBytes: int(80_000, 900_000),
          uploadedByUserId: ownerId,
          verified: isApproved,
          verifiedByUserId: isApproved ? officerForStation(seed.ps).id : null,
          verifiedAt: isApproved ? reviewedAt : null,
          createdAt: submittedAt,
        },
      });
    }

    // Department approvals
    const deptCodes = ["POLICE", "FIRE", "ELECTRICAL", "TRAFFIC", "MUNICIPALITY"];
    for (const [dIndex, code] of deptCodes.entries()) {
      const approver = approverFor(code, seed.ps);
      let status = "PENDING";
      let remarks: string | null = null;
      let conditions: string | null = null;
      let approvalDecidedAt: Date | null = null;

      if (isDraft) {
        status = "PENDING";
      } else if (isPending) {
        // Partially decided so the approvals queue has real work in it.
        if (dIndex === 0) {
          status = "APPROVED";
          remarks = "Site verified. No law-and-order objection.";
          approvalDecidedAt = new Date(reviewedAt.getTime() + 3 * HOUR);
        } else if (dIndex === 1 && !seed.fireNoc) {
          status = "CHANGES_REQUESTED";
          remarks = "Fire NOC not attached and extinguisher count is below requirement.";
          approvalDecidedAt = new Date(reviewedAt.getTime() + 6 * HOUR);
        }
      } else if (isRejected) {
        status = code === "TRAFFIC" ? "REJECTED" : "APPROVED";
        remarks =
          code === "TRAFFIC"
            ? "Proposed site obstructs the designated emergency corridor."
            : "No objection.";
        approvalDecidedAt = decidedAt;
      } else {
        status = "APPROVED";
        approvalDecidedAt = new Date(reviewedAt.getTime() + (dIndex + 1) * 5 * HOUR);
        remarks = {
          POLICE: "Site inspected. Bandobast allotted from the local station.",
          FIRE: seed.fireNoc
            ? "Fire safety arrangements verified against NOC."
            : "Provisional clearance — extinguishers to be augmented before peak days.",
          ELECTRICAL: seed.contractor
            ? "Temporary connection sanctioned; licensed contractor on record."
            : "Clearance issued with the condition that a licensed contractor certifies the wiring.",
          TRAFFIC: "Parking and diversion plan agreed with the local traffic unit.",
          MUNICIPALITY: "Sanitation and waste-clearance schedule agreed.",
        }[code]!;
        conditions = {
          POLICE: "Volunteer list to be submitted daily to the station.",
          FIRE: "Two additional 9 kg ABC extinguishers before peak days.",
          ELECTRICAL: "Load not to exceed the sanctioned value.",
          TRAFFIC: "No parking on the carriageway at any time.",
          MUNICIPALITY: "Waste to be handed to the municipal vehicle twice daily.",
        }[code]!;
      }

      await prisma.departmentApproval.create({
        data: {
          pandalId: pandal.id,
          applicationId: application.id,
          departmentId: deptId(code),
          status,
          officerUserId: status === "PENDING" ? null : approver.id,
          remarks,
          conditions: status === "APPROVED" ? conditions : null,
          slaDueAt: new Date(submittedAt.getTime() + 3 * DAY),
          decidedAt: approvalDecidedAt,
        },
      });
    }

    // QR identity for anything that reached approval
    if (isApproved) {
      const token = randomBytes(16).toString("hex");
      const path = `/pandal/${encodeURIComponent(pandalCode)}?k=${token}`;
      const qrDataUrl = await QRCode.toDataURL(`${APP_URL}${path}`, {
        errorCorrectionLevel: "M",
        margin: 1,
        width: 512,
        color: { dark: "#0b1220", light: "#ffffff" },
      });
      await prisma.qRIdentity.create({
        data: {
          pandalId: pandal.id,
          token,
          publicPath: path,
          qrDataUrl,
          status: isSuspended ? "REVOKED" : "ACTIVE",
          revokedAt: isSuspended ? days(-2) : null,
          issuedAt: decidedAt,
          scanCount: isExpired ? int(30, 90) : int(40, 480),
          lastScannedAt: hours(-int(1, 30)),
        },
      });
    }

    // Audit timeline
    const timeline: {
      action: string;
      summary: string;
      actorId: string | null;
      actorName: string;
      actorRole: string | null;
      dept?: string;
      at: Date;
    }[] = [
      {
        action: "APPLICATION_CREATED",
        summary: `Application ${applicationCode} created for ${seed.name}`,
        actorId: ownerId,
        actorName: organisation!.presidentName,
        actorRole: "ORGANISER",
        at: submittedAt,
      },
    ];

    if (!isDraft) {
      timeline.push({
        action: "APPLICATION_SUBMITTED",
        summary: `Application submitted with ${docTypes.length} supporting documents`,
        actorId: ownerId,
        actorName: organisation!.presidentName,
        actorRole: "ORGANISER",
        at: submittedAt,
      });
      timeline.push({
        action: "APPLICATION_REVIEW_STARTED",
        summary: `Review started at ${stationName}`,
        actorId: officerForStation(seed.ps).id,
        actorName: officerForStation(seed.ps).name,
        actorRole: "POLICE_OFFICER",
        dept: "POLICE",
        at: reviewedAt,
      });
    }

    if (isApproved || isRejected) {
      for (const [dIndex, code] of deptCodes.entries()) {
        const approver = approverFor(code, seed.ps);
        const rejected = isRejected && code === "TRAFFIC";
        timeline.push({
          action: rejected ? "DEPARTMENT_REJECTED" : "DEPARTMENT_APPROVED",
          summary: rejected
            ? `${code} rejected the application`
            : `${code} clearance granted`,
          actorId: approver.id,
          actorName: approver.name,
          actorRole: approver.role,
          dept: code,
          at: new Date(reviewedAt.getTime() + (dIndex + 1) * 5 * HOUR),
        });
      }
    }

    if (isApproved) {
      timeline.push({
        action: "APPLICATION_APPROVED",
        summary: "All five departmental clearances received; application approved",
        actorId: officerForStation(seed.ps).id,
        actorName: officerForStation(seed.ps).name,
        actorRole: "POLICE_OFFICER",
        dept: "POLICE",
        at: decidedAt,
      });
      timeline.push({
        action: "PERMISSION_ACTIVATED",
        summary: `Pandal ID ${pandalCode} issued; permission active ${FESTIVAL_START.toDateString()} – ${(isExpired ? days(-1) : FESTIVAL_END).toDateString()}`,
        actorId: null,
        actorName: "SYSTEM",
        actorRole: null,
        at: decidedAt,
      });
      timeline.push({
        action: "QR_GENERATED",
        summary: "Dynamic QR identity generated and issued to the organiser",
        actorId: null,
        actorName: "SYSTEM",
        actorRole: null,
        at: new Date(decidedAt.getTime() + 60_000),
      });
    }

    if (isRejected) {
      timeline.push({
        action: "APPLICATION_REJECTED",
        summary: "Application rejected on traffic objection",
        actorId: trafficOfficer.id,
        actorName: trafficOfficer.name,
        actorRole: "TRAFFIC_OFFICER",
        dept: "TRAFFIC",
        at: decidedAt,
      });
    }

    if (isExpired) {
      timeline.push({
        action: "PERMISSION_EXPIRED",
        summary: "Permission validity ended; pandal marked expired",
        actorId: null,
        actorName: "SYSTEM",
        actorRole: null,
        at: days(-1),
      });
    }

    if (isSuspended) {
      timeline.push({
        action: "PERMISSION_SUSPENDED",
        summary:
          "Permission suspended after repeated safety violations; QR revoked",
        actorId: officerForStation(seed.ps).id,
        actorName: officerForStation(seed.ps).name,
        actorRole: "POLICE_OFFICER",
        dept: "POLICE",
        at: days(-2),
      });
    }

    for (const entry of timeline) {
      await prisma.auditLog.create({
        data: {
          action: entry.action,
          entityType: "Pandal",
          entityId: pandal.id,
          pandalId: pandal.id,
          actorUserId: entry.actorId,
          actorName: entry.actorName,
          actorRole: entry.actorRole,
          departmentCode: entry.dept ?? null,
          summary: entry.summary,
          createdAt: entry.at,
        },
      });
    }

    createdPandals.push({ id: pandal.id, code: pandalCode, seed });
  }

  console.log(`Created ${createdPandals.length} pandals`);

  // --- Location mismatch on one active pandal -----------------------------
  const mismatchTarget = createdPandals.find(
    (p) => p.seed.name === "Ashoka Road Ganesha Balaga",
  )!;
  await prisma.pandalLocation.update({
    where: { pandalId: mismatchTarget.id },
    data: {
      verifiedLatitude: mismatchTarget.seed.lat + 0.0021,
      verifiedLongitude: mismatchTarget.seed.lng + 0.0016,
      verifiedAt: days(-1),
      mismatchDistanceM: 289,
    },
  });
  await prisma.pandal.update({
    where: { id: mismatchTarget.id },
    data: { locationMismatch: true },
  });
  await prisma.auditLog.create({
    data: {
      action: "LOCATION_MISMATCH_FLAGGED",
      entityType: "Pandal",
      entityId: mismatchTarget.id,
      pandalId: mismatchTarget.id,
      actorUserId: beatForStation(mismatchTarget.seed.ps).id,
      actorName: beatForStation(mismatchTarget.seed.ps).name,
      actorRole: "BEAT_OFFICER",
      departmentCode: "POLICE",
      summary:
        "Physical pandal found 289 m away from the approved location during beat verification",
      createdAt: days(-1),
    },
  });

  // --- Complaints ---------------------------------------------------------
  const liveP = createdPandals.filter((p) =>
    ["ACTIVE", "EXPIRED", "SUSPENDED"].includes(p.seed.outcome),
  );

  const SLA: Record<string, number> = { EMERGENCY: 5, HIGH: 15, MEDIUM: 30, LOW: 60 };
  const CATEGORY_PRIORITY: Record<string, string> = {
    EMERGENCY: "EMERGENCY", MISSING_PERSON: "EMERGENCY", FIRE_SAFETY: "HIGH",
    ELECTRICAL: "HIGH", TRAFFIC: "MEDIUM", NOISE: "MEDIUM", SANITATION: "LOW", OTHER: "LOW",
  };

  // Weighted so the demo has a realistic mix, dominated by noise and traffic.
  const CATEGORY_POOL = [
    "NOISE", "NOISE", "NOISE", "NOISE", "NOISE", "NOISE",
    "TRAFFIC", "TRAFFIC", "TRAFFIC", "TRAFFIC", "TRAFFIC", "TRAFFIC", "TRAFFIC",
    "FIRE_SAFETY", "FIRE_SAFETY", "FIRE_SAFETY",
    "ELECTRICAL", "ELECTRICAL", "ELECTRICAL",
    "SANITATION", "SANITATION", "SANITATION", "SANITATION",
    "EMERGENCY", "MISSING_PERSON", "OTHER", "OTHER",
  ];

  const CITIZEN_NAMES = [
    "Ravi K", "Shruthi B", "Manjunath S", "Anitha R", "Kiran P",
    "Deepa N", "Sudhir Rao", "Bhavya M", "Chetan V", "Latha H",
  ];

  let complaintCounter = 0;
  const complaintRecords: { id: string; pandalId: string; status: string }[] = [];

  for (let i = 0; i < 30; i++) {
    const target = liveP[i % liveP.length];
    const category = CATEGORY_POOL[i % CATEGORY_POOL.length];
    const priority = CATEGORY_PRIORITY[category];
    const slaMinutes = SLA[priority];

    // Spread reports across the last five days, biased towards recent hours.
    const ageMinutes =
      i < 8 ? int(3, 180) : i < 16 ? int(180, 1440) : int(1440, 7200);
    const reportedAt = mins(-ageMinutes);
    const slaDueAt = new Date(reportedAt.getTime() + slaMinutes * 60_000);

    // Older complaints are resolved; recent ones are still in flight.
    let status: string;
    if (ageMinutes > 1440) status = rnd() > 0.15 ? "CLOSED" : "RESOLVED";
    else if (ageMinutes > 240) status = rnd() > 0.35 ? "RESOLVED" : "IN_PROGRESS";
    else if (ageMinutes > 90) status = pick(["IN_PROGRESS", "ASSIGNED", "ESCALATED"]);
    else if (ageMinutes > 30) status = pick(["ASSIGNED", "ACKNOWLEDGED", "IN_PROGRESS"]);
    else status = pick(["NEW", "NEW", "ACKNOWLEDGED"]);

    const isClosedState = status === "RESOLVED" || status === "CLOSED";
    const responseMinutes = int(2, Math.max(4, slaMinutes * 2));
    const acknowledgedAt =
      status === "NEW" ? null : new Date(reportedAt.getTime() + int(1, 6) * 60_000);
    const assignedAt =
      acknowledgedAt && status !== "ACKNOWLEDGED"
        ? new Date(acknowledgedAt.getTime() + int(1, 8) * 60_000)
        : null;
    const firstResponseAt = assignedAt
      ? new Date(assignedAt.getTime() + responseMinutes * 60_000)
      : null;
    const resolvedAt = isClosedState
      ? new Date(reportedAt.getTime() + int(slaMinutes, slaMinutes * 3) * 60_000)
      : null;
    const closedAt =
      status === "CLOSED" && resolvedAt
        ? new Date(resolvedAt.getTime() + int(10, 120) * 60_000)
        : null;

    const slaBreached = resolvedAt
      ? resolvedAt > slaDueAt
      : slaDueAt.getTime() < Date.now();

    complaintCounter += 1;
    const anonymous = rnd() > 0.55;
    const citizen = CITIZEN_NAMES[i % CITIZEN_NAMES.length];
    const bank = COMPLAINT_BANK[category];

    const complaint = await prisma.complaint.create({
      data: {
        complaintCode: `CMP-${YEAR}-${String(complaintCounter).padStart(6, "0")}`,
        pandalId: target.id,
        category,
        description: bank[i % bank.length],
        priority,
        status,
        source: "QR",
        citizenName: anonymous ? null : citizen,
        citizenPhone: anonymous ? null : `+9199${String(80000000 + i * 137).slice(-8)}`,
        isAnonymous: anonymous,
        latitude: target.seed.lat + (rnd() - 0.5) * 0.0008,
        longitude: target.seed.lng + (rnd() - 0.5) * 0.0008,
        address: target.seed.address,
        reportedAt,
        acknowledgedAt,
        assignedAt,
        firstResponseAt,
        resolvedAt,
        closedAt,
        slaMinutes,
        slaDueAt,
        slaBreached,
        escalationLevel: status === "ESCALATED" ? 2 : 1,
        escalatedAt: status === "ESCALATED" ? new Date(slaDueAt.getTime() + 60_000) : null,
        resolutionSummary: isClosedState
          ? pick([
              "Officer attended the spot. Organiser advised and the issue was corrected on site.",
              "Sound level reduced to permissible limits in the presence of the beat officer.",
              "Vehicles towed and no-parking boards reinstated at the location.",
              "Municipal team cleared the waste; organiser instructed to place additional bins.",
              "Electrical contractor called; loose joints insulated and the board covered.",
            ])
          : null,
        resolutionCategory: isClosedState
          ? pick(["ACTION_TAKEN", "ACTION_TAKEN", "ADVISORY_GIVEN", "NO_ISSUE_FOUND"])
          : null,
        citizenTrackingToken: randomBytes(12).toString("hex"),
        createdAt: reportedAt,
      },
    });

    complaintRecords.push({ id: complaint.id, pandalId: target.id, status });

    // Assignment + actions
    if (assignedAt) {
      const beat = beatForStation(target.seed.ps);
      const assigner = officerForStation(target.seed.ps);
      await prisma.complaintAssignment.create({
        data: {
          complaintId: complaint.id,
          assignedToUserId: beat.id,
          assignedByUserId: assigner.id,
          level: 1,
          status: isClosedState ? "COMPLETED" : "ACTIVE",
          note: "Attend and report within SLA.",
          assignedAt,
          acceptedAt: firstResponseAt,
          completedAt: resolvedAt,
        },
      });

      await prisma.complaintAction.createMany({
        data: [
          {
            complaintId: complaint.id,
            actorUserId: assigner.id,
            actorName: assigner.name,
            actionType: "ASSIGNED",
            note: `Assigned to ${beat.name} (${beat.beat ?? "beat"})`,
            createdAt: assignedAt,
          },
          ...(firstResponseAt
            ? [
                {
                  complaintId: complaint.id,
                  actorUserId: beat.id,
                  actorName: beat.name,
                  actionType: "ON_SITE",
                  note: "Reached the pandal and verified the complaint.",
                  createdAt: firstResponseAt,
                },
              ]
            : []),
          ...(resolvedAt
            ? [
                {
                  complaintId: complaint.id,
                  actorUserId: beat.id,
                  actorName: beat.name,
                  actionType: "RESOLVED",
                  note: "Issue addressed on site; organiser counselled.",
                  createdAt: resolvedAt,
                },
              ]
            : []),
        ],
      });
    }

    // Citizen evidence on roughly half the complaints
    if (rnd() > 0.5) {
      await prisma.complaintEvidence.create({
        data: {
          complaintId: complaint.id,
          source: "CITIZEN",
          filePath: "/uploads/demo/citizen-photo.jpg",
          fileName: `citizen-${complaint.complaintCode}.jpg`,
          mimeType: "image/jpeg",
          caption: "Photograph submitted by the citizen at the time of reporting",
          latitude: complaint.latitude,
          longitude: complaint.longitude,
          createdAt: reportedAt,
        },
      });
    }

    // Audit trail
    await prisma.auditLog.create({
      data: {
        action: "COMPLAINT_CREATED",
        entityType: "Complaint",
        entityId: complaint.id,
        pandalId: target.id,
        complaintId: complaint.id,
        actorName: anonymous ? "Anonymous Citizen" : citizen,
        summary: `${complaint.complaintCode} — ${category} reported via QR`,
        createdAt: reportedAt,
      },
    });
    if (assignedAt) {
      const beat = beatForStation(target.seed.ps);
      await prisma.auditLog.create({
        data: {
          action: "COMPLAINT_ASSIGNED",
          entityType: "Complaint",
          entityId: complaint.id,
          pandalId: target.id,
          complaintId: complaint.id,
          actorUserId: officerForStation(target.seed.ps).id,
          actorName: officerForStation(target.seed.ps).name,
          actorRole: "POLICE_OFFICER",
          departmentCode: "POLICE",
          summary: `${complaint.complaintCode} assigned to ${beat.name}`,
          createdAt: assignedAt,
        },
      });
    }
    if (resolvedAt) {
      const beat = beatForStation(target.seed.ps);
      await prisma.auditLog.create({
        data: {
          action: "COMPLAINT_RESOLVED",
          entityType: "Complaint",
          entityId: complaint.id,
          pandalId: target.id,
          complaintId: complaint.id,
          actorUserId: beat.id,
          actorName: beat.name,
          actorRole: "BEAT_OFFICER",
          departmentCode: "POLICE",
          summary: `${complaint.complaintCode} resolved`,
          createdAt: resolvedAt,
        },
      });
    }
  }

  console.log(`Created ${complaintCounter} complaints`);

  // --- Inspections --------------------------------------------------------
  // Live pandals get a routine inspection; the two APPROVED-but-not-yet-open
  // ones get a pre-approval inspection, which is how they reach 15 in total.
  const inspectionTargets = [
    ...liveP,
    ...createdPandals.filter((p) => p.seed.outcome === "APPROVED"),
  ];
  for (const [i, target] of inspectionTargets.entries()) {
    const officer = beatForStation(target.seed.ps);
    const completedAt = hours(-int(3, 96));
    const startedAt = new Date(completedAt.getTime() - int(12, 35) * 60_000);

    // Failures are driven by the same weaknesses the risk engine reads.
    const weak =
      target.seed.extinguishers < 2 ||
      target.seed.exits < 2 ||
      !target.seed.fireNoc ||
      !target.seed.contractor;
    const failCount = weak ? int(2, 4) : int(0, 1);

    const items = CHECKLIST.map((item, index) => {
      const shouldFail = weak && index % 4 === 1 && index / 4 < failCount;
      const critical =
        shouldFail && ["FIRE_EXTINGUISHERS", "EXIT_CLEAR", "NO_EXPOSED_HAZARD"].includes(item.code);
      return {
        category: item.category,
        code: item.code,
        label: item.label,
        result: shouldFail ? "NO" : "YES",
        severity: shouldFail ? (critical ? "CRITICAL" : "MEDIUM") : "NONE",
        remarks: shouldFail
          ? {
              FIRE_EXTINGUISHERS: "Only one extinguisher available; two more required.",
              EXIT_CLEAR: "Exit partially blocked by a stall.",
              NO_EXPOSED_HAZARD: "Exposed joint near the entrance covered temporarily.",
              WIRING_SAFE: "Temporary joints observed on the lighting circuit.",
              PARKING: "Vehicles parked on the carriageway.",
              QUEUE_CONTROL: "Barricading insufficient at the entry point.",
            }[item.code] ?? "Deficiency observed; organiser advised to rectify."
          : null,
      };
    });

    const failed = items.filter((it) => it.result === "NO");
    const criticalIssues = failed.filter((it) => it.severity === "CRITICAL").length;
    const score = Math.round(((items.length - failed.length) / items.length) * 100);
    const overallResult =
      criticalIssues > 0 ? "FAIL" : failed.length > 0 ? "PASS_WITH_OBSERVATIONS" : "PASS";

    const inspection = await prisma.safetyInspection.create({
      data: {
        inspectionCode: `INS-${YEAR}-${String(i + 1).padStart(6, "0")}`,
        pandalId: target.id,
        officerUserId: officer.id,
        type: target.seed.outcome === "APPROVED" ? "PRE_APPROVAL" : i % 5 === 0 ? "COMPLAINT_DRIVEN" : "ROUTINE",
        status: "COMPLETED",
        scheduledAt: startedAt,
        startedAt,
        completedAt,
        latitude: target.seed.lat + (rnd() - 0.5) * 0.0004,
        longitude: target.seed.lng + (rnd() - 0.5) * 0.0004,
        locationVerified: true,
        overallResult,
        score,
        criticalIssues,
        remarks:
          overallResult === "FAIL"
            ? "Critical deficiencies found. Organiser given 24 hours to rectify; re-inspection scheduled."
            : overallResult === "PASS_WITH_OBSERVATIONS"
              ? "Minor observations recorded. Organiser advised."
              : "All checklist items satisfactory.",
        createdAt: startedAt,
      },
    });

    await prisma.inspectionItem.createMany({
      data: items.map((item) => ({ ...item, inspectionId: inspection.id })),
    });

    await prisma.inspectionEvidence.create({
      data: {
        inspectionId: inspection.id,
        filePath: "/uploads/demo/inspection-photo.jpg",
        fileName: `inspection-${inspection.inspectionCode}.jpg`,
        mimeType: "image/jpeg",
        caption: "Site photograph at the time of inspection",
        latitude: target.seed.lat,
        longitude: target.seed.lng,
        capturedAt: completedAt,
        uploadedByUserId: officer.id,
      },
    });

    await prisma.auditLog.create({
      data: {
        action: "INSPECTION_COMPLETED",
        entityType: "SafetyInspection",
        entityId: inspection.id,
        pandalId: target.id,
        actorUserId: officer.id,
        actorName: officer.name,
        actorRole: "BEAT_OFFICER",
        departmentCode: "POLICE",
        summary: `${inspection.inspectionCode} completed — ${overallResult} (${score}%)`,
        createdAt: completedAt,
      },
    });
  }
  console.log(`Created ${inspectionTargets.length} inspections`);

  // --- Traffic incidents --------------------------------------------------
  const incidents = [
    { type: "CONGESTION", severity: "HIGH", description: "Heavy congestion on Gandhi Bazaar Main Road; visitor vehicles blocking the carriageway.", lat: 13.9315, lng: 75.5675, status: "RESPONDING", ward: "Gandhi Bazaar" },
    { type: "ILLEGAL_PARKING", severity: "MEDIUM", description: "Two-wheelers parked inside the no-parking zone at Kote Circle.", lat: 13.926, lng: 75.5646, status: "OPEN", ward: "Durgigudi" },
    { type: "CROWD_SPILL", severity: "HIGH", description: "Queue spilling onto the road at Durgigudi pandal entrance.", lat: 13.9249, lng: 75.567, status: "OPEN", ward: "Durgigudi" },
    { type: "BLOCKAGE", severity: "MEDIUM", description: "Decoration truck blocking Balaraj Urs Road.", lat: 13.936, lng: 75.5717, status: "CLEARED", ward: "Balaraj Urs Road" },
    { type: "CONGESTION", severity: "MEDIUM", description: "Slow-moving traffic near Sagar Road bus stand.", lat: 13.9447, lng: 75.5658, status: "CLEARED", ward: "Sagar Road" },
  ];
  for (const [i, incident] of incidents.entries()) {
    await prisma.trafficIncident.create({
      data: {
        incidentCode: `INC-${YEAR}-${String(i + 1).padStart(4, "0")}`,
        type: incident.type,
        severity: incident.severity,
        description: incident.description,
        latitude: incident.lat,
        longitude: incident.lng,
        status: incident.status,
        reportedByUserId: trafficOfficer.id,
        reportedAt: hours(-int(1, 20)),
        clearedAt: incident.status === "CLEARED" ? hours(-int(1, 4)) : null,
      },
    });
  }

  // --- Immersion plans ----------------------------------------------------
  const immersionTargets = createdPandals.filter((p) =>
    ["ACTIVE", "APPROVED"].includes(p.seed.outcome),
  );

  for (const [i, target] of immersionTargets.entries()) {
    // A spread across the lifecycle: some complete, some in transit, some new.
    const stage = i % 6;
    const slot = stage === 0 ? null : slots[i % slots.length];

    const status =
      stage === 0
        ? "REGISTERED"
        : stage === 1
          ? "SLOT_ALLOCATED"
          : stage === 2
            ? "ROUTE_ASSIGNED"
            : stage === 3
              ? "VERIFIED"
              : stage === 4
                ? "IN_PROGRESS"
                : "COMPLETED";

    const policeStatus =
      status === "REGISTERED"
        ? "PENDING"
        : status === "SLOT_ALLOCATED"
          ? "ALLOCATED"
          : status === "COMPLETED"
            ? "COMPLETED"
            : status === "IN_PROGRESS"
              ? "IN_TRANSIT"
              : "VERIFIED";

    const point = immersionPoints[i % immersionPoints.length];

    const plan = await prisma.immersionPlan.create({
      data: {
        immersionCode: `IMM-${YEAR}-${String(i + 1).padStart(4, "0")}`,
        pandalId: target.id,
        slotId: slot?.id ?? null,
        requestedDate: slot?.date ?? IMMERSION_DAYS[i % IMMERSION_DAYS.length],
        vehicleType: target.seed.idolFt > 14 ? "TRUCK" : target.seed.idolFt > 10 ? "TRACTOR" : "TEMPO",
        vehicleNumber: `KA-14-${pick(["A", "B", "C", "M", "N"])}${pick(["A", "B", "J", "K"])}-${int(1000, 9999)}`,
        driverName: PRESIDENT_NAMES[(i + 3) % PRESIDENT_NAMES.length],
        driverPhone: `+9198470${String(30000 + i).slice(-5)}`,
        personCount: Math.max(10, Math.round(target.seed.volunteers * 1.5)),
        holdingAreaName:
          stage >= 2 ? `Holding Area ${String.fromCharCode(65 + (i % 4))} — ${point.name}` : null,
        routeJson:
          stage >= 2
            ? JSON.stringify({
                type: "LineString",
                coordinates: [
                  [target.seed.lng, target.seed.lat],
                  [(target.seed.lng + point.lng) / 2, (target.seed.lat + point.lat) / 2 + 0.0015],
                  [point.lng, point.lat],
                ],
              })
            : null,
        routeDistanceKm: stage >= 2 ? Number((2 + rnd() * 5).toFixed(1)) : null,
        trafficControls:
          stage >= 2
            ? "Rolling block on the main road; two traffic points and one pilot vehicle."
            : null,
        escortRequired: target.seed.footfall > 12000,
        status,
        policeStatus,
        departedAt: ["IN_PROGRESS", "COMPLETED"].includes(status) ? hours(-int(2, 6)) : null,
        arrivedAt: status === "COMPLETED" ? hours(-int(1, 2)) : null,
        completedAt: status === "COMPLETED" ? hours(-int(0, 1)) : null,
        remarks: status === "COMPLETED" ? "Immersion completed peacefully; area cleared." : null,
      },
    });

    if (slot) {
      await prisma.immersionSlot.update({
        where: { id: slot.id },
        data: { allocated: { increment: 1 } },
      });
    }

    await prisma.auditLog.create({
      data: {
        action: "IMMERSION_REGISTERED",
        entityType: "ImmersionPlan",
        entityId: plan.id,
        pandalId: target.id,
        actorName: "Organiser",
        actorRole: "ORGANISER",
        summary: `${plan.immersionCode} registered for ${plan.requestedDate.toDateString()}`,
        createdAt: days(-int(2, 6)),
      },
    });

    if (status === "COMPLETED") {
      await prisma.auditLog.create({
        data: {
          action: "IMMERSION_COMPLETED",
          entityType: "ImmersionPlan",
          entityId: plan.id,
          pandalId: target.id,
          actorUserId: trafficOfficer.id,
          actorName: trafficOfficer.name,
          actorRole: "TRAFFIC_OFFICER",
          departmentCode: "TRAFFIC",
          summary: `${plan.immersionCode} completed at ${point.name}`,
          createdAt: hours(-1),
        },
      });
    }
  }
  console.log(`Created ${immersionTargets.length} immersion plans`);

  // --- Visitor feedback ---------------------------------------------------
  const FEEDBACK_POSITIVE = [
    "Beautiful decoration and very well organised. The queue moved quickly.",
    "Lovely idol and the volunteers were very helpful with the elderly.",
    "Clean surroundings and drinking water was available. Well done.",
    "Darshan was peaceful, separate queues for men and women were maintained.",
    "The lighting work this year is excellent. Parking was easy to find.",
  ];
  const FEEDBACK_MIXED = [
    "Good pandal but the queue management could be better during the evening.",
    "Nice decoration, though parking nearby is very difficult after 7 PM.",
    "Idol is beautiful but the sound was a little loud for the neighbourhood.",
  ];
  const FEEDBACK_POOR = [
    "Very crowded with no crowd control. Felt unsafe near the entrance.",
    "Loudspeakers far too loud and the area around the pandal was dirty.",
  ];
  const VISITOR_NAMES = [
    "Ramya S", "Karthik B", "Nagaraj M", "Divya P", "Harsha K",
    "Sowmya R", "Vinay Kumar", "Ashwini T",
  ];

  let feedbackCount = 0;
  for (const target of liveP) {
    // A pandal with open complaints and weak safety reads worse to visitors —
    // the ratings should not contradict what the risk engine already knows.
    const weak =
      target.seed.extinguishers < 2 || target.seed.exits < 2 || !target.seed.fireNoc;
    const reviews = int(2, 6);

    for (let i = 0; i < reviews; i++) {
      const roll = rnd();
      const rating = weak
        ? roll > 0.75 ? 4 : roll > 0.4 ? 3 : roll > 0.15 ? 2 : 1
        : roll > 0.55 ? 5 : roll > 0.2 ? 4 : roll > 0.08 ? 3 : 2;

      const bank =
        rating >= 4 ? FEEDBACK_POSITIVE : rating === 3 ? FEEDBACK_MIXED : FEEDBACK_POOR;
      const anonymous = rnd() > 0.5;

      await prisma.feedback.create({
        data: {
          pandalId: target.id,
          rating,
          comment: rnd() > 0.25 ? pick(bank) : null,
          visitorName: anonymous ? null : pick(VISITOR_NAMES),
          isAnonymous: anonymous,
          createdAt: hours(-int(1, 96)),
        },
      });
      feedbackCount += 1;
    }
  }
  console.log(`Created ${feedbackCount} visitor reviews`);

  // --- Notifications ------------------------------------------------------
  const openCritical = await prisma.complaint.findMany({
    where: { status: { in: ["NEW", "ESCALATED"] } },
    include: { pandal: true },
    take: 8,
  });
  for (const complaint of openCritical) {
    await prisma.notification.create({
      data: {
        title: `${complaint.priority} complaint — ${complaint.complaintCode}`,
        body: `${complaint.category} reported at ${complaint.pandal?.name ?? "unknown pandal"}`,
        type: complaint.priority === "EMERGENCY" ? "CRITICAL" : "WARNING",
        targetRole: "POLICE_OFFICER",
        entityType: "Complaint",
        entityId: complaint.id,
        pandalId: complaint.pandalId,
        complaintId: complaint.id,
        createdAt: complaint.reportedAt,
      },
    });
  }

  // --- Risk scoring (uses the real engine) --------------------------------
  console.log("Computing risk scores…");
  const { recomputePandalRisk } = await import("../src/lib/services/risk");
  for (const p of createdPandals) {
    await recomputePandalRisk(p.id, "SEED");
  }

  // --- Summary ------------------------------------------------------------
  const [pandalCount, complaintCount, inspectionCount, userCount, auditCount, feedbackTotal] =
    await Promise.all([
      prisma.pandal.count(),
      prisma.complaint.count(),
      prisma.safetyInspection.count(),
      prisma.user.count(),
      prisma.auditLog.count(),
      prisma.feedback.count(),
    ]);
  const cityGroups = await prisma.pandalLocation.groupBy({ by: ["city"], _count: true });

  const byRisk = await prisma.pandal.groupBy({
    by: ["currentRiskLevel"],
    _count: true,
  });

  console.log("\n─────────────────────────────────────────");
  console.log(`Pandals      ${pandalCount}`);
  console.log(`Complaints   ${complaintCount}`);
  console.log(`Inspections  ${inspectionCount}`);
  console.log(`Users        ${userCount}`);
  console.log(`Audit rows   ${auditCount}`);
  console.log(`Feedback     ${feedbackTotal}`);
  console.log(`Cities       ${cityGroups.map((c) => `${c.city}:${c._count}`).join("  ")}`);
  console.log(`Risk mix     ${byRisk.map((r) => `${r.currentRiskLevel}:${r._count}`).join("  ")}`);
  console.log(`Password     ${DEMO_PASSWORD}`);
  console.log("─────────────────────────────────────────\n");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
