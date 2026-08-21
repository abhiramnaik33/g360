import { z } from "zod";
import { COMPLAINT_CATEGORIES, PRIORITIES, RESOLUTION_CATEGORIES } from "@/lib/constants/domain";

const categoryValues = Object.values(COMPLAINT_CATEGORIES) as [string, ...string[]];
const priorityValues = Object.values(PRIORITIES) as [string, ...string[]];
const resolutionValues = Object.values(RESOLUTION_CATEGORIES) as [string, ...string[]];

/** Citizen-submitted report. Contact details are optional by design. */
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
      dataUrl: z.string().startsWith("data:image/", "Only image files are accepted"),
      fileName: z.string().max(200),
    })
    .nullable()
    .optional(),
});

export type CitizenReportInput = z.infer<typeof citizenReportSchema>;

export const assignComplaintSchema = z.object({
  assignedToUserId: z.string().uuid("Choose an officer"),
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

export const officerComplaintSchema = z.object({
  pandalId: z.string().uuid().nullable().optional(),
  category: z.enum(categoryValues),
  description: z.string().trim().min(10).max(2000),
  priority: z.enum(priorityValues).optional(),
  latitude: z.number().nullable().optional(),
  longitude: z.number().nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
});
