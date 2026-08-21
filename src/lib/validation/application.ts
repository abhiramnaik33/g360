import { z } from "zod";
import {
  DOCUMENT_TYPES,
  ROAD_TYPES,
  VEHICLE_TYPES,
} from "@/lib/constants/domain";

const phone = z
  .string()
  .trim()
  .regex(/^[+]?[0-9\s-]{10,15}$/, "Enter a valid phone number");

export const organisationStepSchema = z.object({
  name: z.string().trim().min(3, "Organisation name is required").max(160),
  type: z.enum(["MANDAL", "TRUST", "SOCIETY", "RESIDENT_ASSOCIATION", "OTHER"]),
  registrationNumber: z.string().trim().max(60).optional().nullable(),
  establishedYear: z
    .number()
    .int()
    .min(1900)
    .max(new Date().getFullYear())
    .optional()
    .nullable(),
  address: z.string().trim().min(6, "Address is required").max(300),
  presidentName: z.string().trim().min(3, "President name is required").max(120),
  presidentPhone: phone,
  secretaryName: z.string().trim().max(120).optional().nullable(),
  secretaryPhone: z.string().trim().max(20).optional().nullable(),
  email: z.string().trim().email("Enter a valid email").optional().nullable(),
});

export const locationStepSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  address: z.string().trim().min(6, "Site address is required").max(300),
  landmark: z.string().trim().max(160).optional().nullable(),
  ward: z.string().trim().min(2, "Select a ward"),
  beat: z.string().trim().max(40).optional().nullable(),
  policeStationId: z.string().uuid("Select the jurisdictional police station"),
  roadType: z.enum(
    Object.values(ROAD_TYPES) as [string, ...string[]],
  ),
  accessWidthM: z.number().min(0).max(60).optional().nullable(),
  nearSensitiveLocation: z.boolean(),
  sensitiveLocationNote: z.string().trim().max(300).optional().nullable(),
});

export const festivalStepSchema = z.object({
  pandalName: z.string().trim().min(3, "Pandal name is required").max(160),
  festivalStartDate: z.string().min(4, "Start date is required"),
  festivalEndDate: z.string().min(4, "End date is required"),
  expectedDailyFootfall: z
    .number()
    .int()
    .min(0, "Enter the expected daily footfall")
    .max(1_000_000),
  peakHoursStart: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM"),
  peakHoursEnd: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM"),
  soundSystemUsed: z.boolean(),
  soundStartTime: z.string().optional().nullable(),
  soundEndTime: z.string().optional().nullable(),
  volunteerCount: z.number().int().min(0).max(5000),
  pandalSizeSqm: z.number().min(0).max(20000).optional().nullable(),
  idolHeightFt: z.number().min(0).max(100).optional().nullable(),
});

export const safetyStepSchema = z.object({
  fireExtinguishers: z.number().int().min(0).max(200),
  fireNocNumber: z.string().trim().max(80).optional().nullable(),
  electricalLoadKw: z.number().min(0).max(1000).optional().nullable(),
  electricalContractor: z.string().trim().max(160).optional().nullable(),
  emergencyExits: z.number().int().min(0).max(50),
  cctvCameras: z.number().int().min(0).max(200),
  firstAidAvailable: z.boolean(),
  drinkingWaterAvailable: z.boolean(),
  toiletsAvailable: z.boolean(),
});

export const documentStepSchema = z.object({
  documents: z
    .array(
      z.object({
        type: z.enum(Object.values(DOCUMENT_TYPES) as [string, ...string[]]),
        fileName: z.string().max(200),
        dataUrl: z.string().startsWith("data:"),
      }),
    )
    .max(12),
});

export const immersionStepSchema = z
  .object({
    requestedDate: z.string().optional().nullable(),
    vehicleType: z
      .enum(Object.values(VEHICLE_TYPES) as [string, ...string[]])
      .optional()
      .nullable(),
    vehicleNumber: z.string().trim().max(20).optional().nullable(),
    personCount: z.number().int().min(0).max(500).optional().nullable(),
    escortRequired: z.boolean().optional(),
  })
  .optional()
  .nullable();

/** The complete payload accepted at submission. */
export const applicationSubmitSchema = z.object({
  organisation: organisationStepSchema,
  location: locationStepSchema,
  festival: festivalStepSchema,
  safety: safetyStepSchema,
  documents: documentStepSchema.shape.documents,
  immersion: immersionStepSchema,
});

export type ApplicationSubmitInput = z.infer<typeof applicationSubmitSchema>;

/** Drafts are saved partially, so nothing is required until submission. */
export const applicationDraftSchema = z.object({
  step: z.number().int().min(1).max(8),
  applicationId: z.string().uuid().optional(),
  payload: z.record(z.string(), z.unknown()),
});
