import { z } from "zod";
import {
  CITIES,
  COMPLAINT_CATEGORIES,
  DOCUMENT_TYPES,
  PRIORITIES,
  RESOLUTION_CATEGORIES,
  ROAD_TYPES,
  VEHICLE_TYPE_LABELS,
} from "./constants.js";

/**
 * Request schemas. Routes parse with these before a service is ever called, so
 * a service can trust the shape of what it receives.
 *
 * Note for anyone porting from the Prisma build: identifiers are Mongo
 * ObjectIds now, not UUIDs — objectId below is the only place that changes.
 */

export const objectId = z
  .string()
  .trim()
  .regex(/^[a-f\d]{24}$/i, "Not a valid identifier");

const phone = z
  .string()
  .trim()
  .regex(/^[+]?[0-9\s-]{10,15}$/, "Enter a valid 10-digit phone number");

const values = <T extends Record<string, string>>(source: T) =>
  Object.values(source) as [string, ...string[]];

const categoryValues = values(COMPLAINT_CATEGORIES);
const priorityValues = values(PRIORITIES);
const resolutionValues = values(RESOLUTION_CATEGORIES);
const roadTypeValues = values(ROAD_TYPES);
const documentTypeValues = values(DOCUMENT_TYPES);
const vehicleTypeValues = Object.keys(VEHICLE_TYPE_LABELS) as [string, ...string[]];

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

// ---------------------------------------------------------------------------
// Host registration (the public front door)
// ---------------------------------------------------------------------------

export const hostRegistrationSchema = z
  .object({
    organisationName: z.string().trim().min(3, "Enter the Sangha / organisation name").max(160),
    presidentName: z.string().trim().min(3, "Enter the Adhyaksha (president) name").max(120),
    presidentPhone: phone,
    email: z.string().trim().toLowerCase().email("Enter a valid email address"),
    password: z.string().min(8, "Use at least 8 characters").max(100),
    organisationType: z.enum(["MANDAL", "TRUST", "SOCIETY", "RESIDENT_ASSOCIATION", "OTHER"]),
    registrationNumber: z.string().trim().max(60).optional().nullable(),
    establishedYear: z.number().int().min(1900).max(new Date().getFullYear()).optional().nullable(),
    secretaryName: z.string().trim().max(120).optional().nullable(),
    secretaryPhone: z.string().trim().max(20).optional().nullable(),
    organisationAddress: z.string().trim().min(6, "Enter the organisation address").max(300),

    pandalName: z.string().trim().min(3, "Enter the pandal name").max(160),
    city: z.enum(CITIES.map((c) => c.name) as [string, ...string[]]),
    ward: z.string().trim().min(2, "Enter the ward or locality").max(80),
    address: z.string().trim().min(6, "Enter the site address").max(300),
    landmark: z.string().trim().max(160).optional().nullable(),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    roadType: z.enum(roadTypeValues),
    accessWidthM: z.number().min(0).max(60).optional().nullable(),
    nearSensitiveLocation: z.boolean().default(false),

    festivalStartDate: z.string().min(4, "Choose the start date"),
    festivalEndDate: z.string().min(4, "Choose the end date"),
    expectedDailyFootfall: z
      .number()
      .int()
      .min(0, "Enter the expected daily visitors")
      .max(1_000_000),
    peakHoursStart: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM"),
    peakHoursEnd: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM"),
    soundSystemUsed: z.boolean().default(false),
    soundStartTime: z.string().optional().nullable(),
    soundEndTime: z.string().optional().nullable(),
    volunteerCount: z.number().int().min(0).max(5000),
    idolHeightFt: z.number().min(0).max(100).optional().nullable(),
    pandalSizeSqm: z.number().min(0).max(20000).optional().nullable(),

    fireExtinguishers: z.number().int().min(0).max(200),
    fireNocNumber: z.string().trim().max(80).optional().nullable(),
    emergencyExits: z.number().int().min(0).max(50),
    electricalLoadKw: z.number().min(0).max(1000).optional().nullable(),
    electricalContractor: z.string().trim().max(160).optional().nullable(),
    cctvCameras: z.number().int().min(0).max(200),
    firstAidAvailable: z.boolean().default(false),
    drinkingWaterAvailable: z.boolean().default(false),
    toiletsAvailable: z.boolean().default(false),

    declaration: z.literal(true, { message: "You must accept the declaration to submit" }),
  })
  .refine((v) => new Date(v.festivalEndDate) >= new Date(v.festivalStartDate), {
    message: "The end date cannot be before the start date",
    path: ["festivalEndDate"],
  });

export const hostDecisionSchema = z.object({
  decision: z.enum(["APPROVE", "DENY"]),
  remarks: z.string().trim().max(1000).optional(),
});

export const messageSchema = z.object({
  body: z.string().trim().min(2, "Write a message").max(2000),
});

// ---------------------------------------------------------------------------
// Citizen surfaces
// ---------------------------------------------------------------------------

export const citizenReportSchema = z.object({
  pandalCode: z.string().trim().min(1, "Pandal code is required"),
  category: z.enum(categoryValues, { message: "Choose an issue type" }),
  description: z
    .string()
    .trim()
    .min(10, "Please describe the issue in at least 10 characters")
    .max(2000, "Please keep the description under 2000 characters"),
  citizenName: z.string().trim().max(120).optional().or(z.literal("")),
  citizenPhone: z
    .string()
    .trim()
    .regex(/^[+]?[0-9\s-]{6,15}$/, "Enter a valid phone number")
    .optional()
    .or(z.literal("")),
  isAnonymous: z.boolean().default(true),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  photo: z
    .object({
      dataUrl: z
        .string()
        .refine(
          (value) => value.startsWith("data:image/") || value.startsWith("data:video/"),
          "Attach an image or a short video",
        ),
      fileName: z.string().max(200),
    })
    .nullable()
    .optional(),

  // Section 13. Only read when the category is MISSING_PERSON; the report form
  // asks for these instead of a free-text description alone, because a
  // description written in a panic tends to omit exactly what a searching
  // officer needs first.
  missingPerson: z
    .object({
      name: z.string().trim().max(120).optional().or(z.literal("")),
      age: z.number().int().min(0).max(120).nullable().optional(),
      gender: z.string().trim().max(20).optional().or(z.literal("")),
      clothing: z.string().trim().max(300).optional().or(z.literal("")),
      lastSeenPlace: z.string().trim().max(200).optional().or(z.literal("")),
      lastSeenAt: z.string().trim().max(40).optional().or(z.literal("")),
      identifyingMarks: z.string().trim().max(300).optional().or(z.literal("")),
      contactName: z.string().trim().max(120).optional().or(z.literal("")),
      contactPhone: z
        .string()
        .trim()
        .regex(/^[+]?[0-9\s-]{6,15}$/, "Enter a valid phone number")
        .optional()
        .or(z.literal("")),
    })
    .nullable()
    .optional(),
});

export const feedbackSchema = z.object({
  pandalCode: z.string().trim().min(1),
  rating: z.number().int().min(1, "Choose a rating").max(5),
  comment: z.string().trim().max(1000).optional().nullable(),
  visitorName: z.string().trim().max(120).optional().nullable(),
  isAnonymous: z.boolean().default(true),
});

// ---------------------------------------------------------------------------
// Complaint workflow
// ---------------------------------------------------------------------------

export const officerComplaintSchema = z.object({
  pandalId: objectId.nullable().optional(),
  category: z.enum(categoryValues),
  description: z.string().trim().min(10).max(2000),
  priority: z.enum(priorityValues).optional(),
  latitude: z.number().nullable().optional(),
  longitude: z.number().nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
});

export const assignComplaintSchema = z.object({
  assignedToUserId: objectId,
  note: z.string().trim().max(500).optional(),
});

export const resolveComplaintSchema = z.object({
  summary: z
    .string()
    .trim()
    .min(10, "Describe the action taken in at least 10 characters")
    .max(2000),
  category: z.enum(resolutionValues, { message: "Choose a resolution type" }),
});

export const closeComplaintSchema = z.object({
  note: z.string().trim().max(500).optional(),
});

export const escalateComplaintSchema = z.object({
  reason: z.string().trim().min(3, "Give a reason for escalating").max(500),
});

export const complaintEvidenceSchema = z.object({
  files: z
    .array(
      z.object({
        dataUrl: z.string().startsWith("data:image/", "Only image files are accepted"),
        fileName: z.string().max(200),
        caption: z.string().trim().max(200).optional().nullable(),
      }),
    )
    .min(1, "Attach at least one photo")
    .max(6),
});

// ---------------------------------------------------------------------------
// Inspections
// ---------------------------------------------------------------------------

export const startInspectionSchema = z.object({
  pandalId: objectId,
  type: z.string().trim().max(40).optional(),
  complaintId: objectId.nullable().optional(),
  latitude: z.number().nullable().optional(),
  longitude: z.number().nullable().optional(),
});

export const completeInspectionSchema = z.object({
  answers: z.array(
    z.object({
      code: z.string().trim().min(1),
      result: z.enum(["YES", "NO", "NA"]),
      remarks: z.string().trim().max(500).optional().nullable(),
    }),
  ),
  remarks: z.string().trim().max(2000).optional().nullable(),
  latitude: z.number().nullable().optional(),
  longitude: z.number().nullable().optional(),
  evidence: z
    .array(
      z.object({
        dataUrl: z.string().startsWith("data:image/"),
        caption: z.string().trim().max(200).optional().nullable(),
      }),
    )
    .max(6)
    .optional(),
});

// ---------------------------------------------------------------------------
// Applications & approvals
// ---------------------------------------------------------------------------

export const applicationDocumentSchema = z.object({
  type: z.enum(documentTypeValues),
  fileName: z.string().max(200),
  dataUrl: z.string().startsWith("data:"),
});

export const applicationSubmitSchema = z.object({
  documents: z.array(applicationDocumentSchema).max(12).optional(),
  remarks: z.string().trim().max(1000).optional(),
});

export const applicationReviewSchema = z.object({
  action: z.enum(["START_REVIEW", "REQUEST_CHANGES"]),
  remarks: z.string().trim().max(1000).optional(),
});

export const approvalDecisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED", "CHANGES_REQUESTED"]),
  remarks: z.string().trim().min(3, "Record a remark with the decision").max(1000),
  conditions: z.string().trim().max(1000).optional().nullable(),
});

// ---------------------------------------------------------------------------
// Pandal lifecycle
// ---------------------------------------------------------------------------

export const lifecycleSchema = z.object({
  reason: z.string().trim().max(1000).optional(),
});

export const suspendSchema = z.object({
  reason: z.string().trim().min(3, "A suspension needs a recorded reason").max(1000),
});

// ---------------------------------------------------------------------------
// Traffic
// ---------------------------------------------------------------------------

export const trafficPlanSchema = z.object({
  title: z.string().trim().min(3, "Give the measure a title").max(160),
  type: z.string().trim().min(2),
  description: z.string().trim().max(1000).optional().nullable(),
  pandalId: objectId.nullable().optional(),
  city: z.string().trim().max(80).optional(),
  ward: z.string().trim().max(80).optional().nullable(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  severity: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(),
  status: z.enum(["PLANNED", "ACTIVE", "LIFTED"]).optional(),
  activeFrom: z.string().optional().nullable(),
  activeTo: z.string().optional().nullable(),
});

export const trafficUpdateSchema = z.object({
  status: z.enum(["PLANNED", "ACTIVE", "LIFTED"]).optional(),
  severity: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(),
  description: z.string().trim().max(1000).optional().nullable(),
});

// ---------------------------------------------------------------------------
// Immersion
// ---------------------------------------------------------------------------

export const immersionRegisterSchema = z.object({
  pandalId: objectId,
  requestedDate: z.string().min(4, "Choose the immersion date"),
  vehicleType: z.enum(vehicleTypeValues),
  vehicleNumber: z.string().trim().max(20).optional().nullable(),
  driverName: z.string().trim().max(120).optional().nullable(),
  driverPhone: z.string().trim().max(20).optional().nullable(),
  personCount: z.number().int().min(0).max(500),
});

export const immersionSlotSchema = z.object({
  slotId: objectId,
});

export const immersionRouteSchema = z.object({
  holdingAreaName: z.string().trim().min(2, "Name the holding area").max(160),
  trafficControls: z.string().trim().min(2, "Describe the traffic controls").max(1000),
  routeDistanceKm: z.number().min(0).max(500).optional().nullable(),
  escortRequired: z.boolean().optional(),
});

export const immersionAdvanceSchema = z.object({
  stage: z.enum(["VERIFIED", "IN_PROGRESS", "COMPLETED", "CANCELLED"]),
  remarks: z.string().trim().max(1000).optional(),
});
