import { z } from "zod";
import { CITIES, ROAD_TYPES } from "@/lib/constants/domain";

const phone = z
  .string()
  .trim()
  .regex(/^[+]?[0-9\s-]{10,15}$/, "Enter a valid 10-digit phone number");

/** The public host registration form. */
export const hostRegistrationSchema = z
  .object({
    // Who is hosting
    organisationName: z
      .string()
      .trim()
      .min(3, "Enter the Sangha / organisation name")
      .max(160),
    presidentName: z
      .string()
      .trim()
      .min(3, "Enter the Adhyaksha (president) name")
      .max(120),
    presidentPhone: phone,
    email: z.string().trim().toLowerCase().email("Enter a valid email address"),
    password: z
      .string()
      .min(8, "Use at least 8 characters")
      .max(100),
    organisationType: z.enum([
      "MANDAL",
      "TRUST",
      "SOCIETY",
      "RESIDENT_ASSOCIATION",
      "OTHER",
    ]),
    registrationNumber: z.string().trim().max(60).optional().nullable(),
    establishedYear: z
      .number()
      .int()
      .min(1900)
      .max(new Date().getFullYear())
      .optional()
      .nullable(),
    secretaryName: z.string().trim().max(120).optional().nullable(),
    secretaryPhone: z.string().trim().max(20).optional().nullable(),
    organisationAddress: z
      .string()
      .trim()
      .min(6, "Enter the organisation address")
      .max(300),

    // The pandal
    pandalName: z.string().trim().min(3, "Enter the pandal name").max(160),
    city: z.enum(CITIES.map((c) => c.name) as [string, ...string[]]),
    ward: z.string().trim().min(2, "Enter the ward or locality").max(80),
    address: z.string().trim().min(6, "Enter the site address").max(300),
    landmark: z.string().trim().max(160).optional().nullable(),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    roadType: z.enum(Object.values(ROAD_TYPES) as [string, ...string[]]),
    accessWidthM: z.number().min(0).max(60).optional().nullable(),
    nearSensitiveLocation: z.boolean().default(false),

    // The celebration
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

    // Safety
    fireExtinguishers: z.number().int().min(0).max(200),
    fireNocNumber: z.string().trim().max(80).optional().nullable(),
    emergencyExits: z.number().int().min(0).max(50),
    electricalLoadKw: z.number().min(0).max(1000).optional().nullable(),
    electricalContractor: z.string().trim().max(160).optional().nullable(),
    cctvCameras: z.number().int().min(0).max(200),
    firstAidAvailable: z.boolean().default(false),
    drinkingWaterAvailable: z.boolean().default(false),
    toiletsAvailable: z.boolean().default(false),

    declaration: z.literal(true, {
      message: "You must accept the declaration to submit",
    }),
  })
  .refine(
    (v) => new Date(v.festivalEndDate) >= new Date(v.festivalStartDate),
    { message: "The end date cannot be before the start date", path: ["festivalEndDate"] },
  );

export type HostRegistrationForm = z.infer<typeof hostRegistrationSchema>;

/** Visitor feedback left after scanning the QR. */
export const feedbackSchema = z.object({
  pandalCode: z.string().trim().min(1),
  rating: z.number().int().min(1, "Choose a rating").max(5),
  comment: z.string().trim().max(1000).optional().nullable(),
  visitorName: z.string().trim().max(120).optional().nullable(),
  isAnonymous: z.boolean().default(true),
});

export const messageSchema = z.object({
  body: z.string().trim().min(2, "Write a message").max(2000),
});

export const hostDecisionSchema = z.object({
  decision: z.enum(["APPROVE", "DENY"]),
  remarks: z.string().trim().max(1000).optional(),
});
