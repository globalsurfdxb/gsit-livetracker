import { z } from "zod";

const url = z
  .string()
  .trim()
  .max(2000)
  .refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v), "Must be a full URL starting with http:// or https://")
  .nullable()
  .optional();

/** Old URL: a full URL, or "#" when the page had no old URL. */
const oldUrl = z
  .string()
  .trim()
  .max(2000)
  .refine((v) => v === "" || v === "#" || /^https?:\/\/\S+$/i.test(v), "Must be a full URL starting with http:// or https://, or # if there is no old URL")
  .nullable()
  .optional();

export const pageLinksSchema = z.object({
  version: z.string().optional().nullable(),
  stagingUrl: url,
  liveUrl: url,
  oldUrl,
  notes: z.string().max(5000).nullable().optional(),
});

export const createPageSchema = z.object({
  title: z.string().trim().min(2).max(200),
  parentId: z.string().optional().nullable(),
  categoryId: z.string().min(1),
  sectionId: z.string().optional().nullable(),
});

export const checkSchema = z.object({ itemId: z.string().min(1), checked: z.boolean() });
export const approveSchema = z.object({ comment: z.string().max(2000).optional().nullable(), version: z.string().optional().nullable() });
export const requestChangesSchema = z.object({ comment: z.string().trim().min(1, "Comment is required").max(2000), version: z.string().optional().nullable() });
export const resolveChangesSchema = z.object({ comment: z.string().trim().max(2000).optional().nullable(), version: z.string().optional().nullable() });
export const sendBackSchema = z.object({
  toStageKey: z.string().min(1),
  comment: z.string().trim().min(1, "Comment is required").max(2000),
  version: z.string().optional().nullable(),
});
export const reopenSchema = z.object({ comment: z.string().trim().min(1, "Comment is required").max(2000) });

export const pageFilterSchema = z.object({
  q: z.string().optional(),
  category: z.string().optional(),
  stage: z.string().optional(),
  status: z.enum(["NOT_STARTED", "IN_PROGRESS", "CHANGES_REQUESTED", "LIVE_READY"]).optional(),
});

// ── admin ──
export const stageCreateSchema = z.object({
  key: z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9_-]{1,20}$/, "2–21 chars: lowercase letters, digits, - or _"),
  name: z.string().trim().min(2).max(60),
  team: z.string().trim().min(1).max(80),
  isOptional: z.boolean().default(false),
  /** insert after this stage id; omitted = at the end */
  afterStageId: z.string().optional().nullable(),
  requireForExisting: z.boolean().default(false),
});

export const stageUpdateSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  team: z.string().trim().min(1).max(80).optional(),
  isOptional: z.boolean().optional(),
  isActive: z.boolean().optional(),
  assigneeIds: z.array(z.string()).optional(),
  requireForExisting: z.boolean().default(false),
});

export const stageReorderSchema = z.object({ stageIds: z.array(z.string()).min(1), requireForExisting: z.boolean().default(false) });

const optionalText = (max: number) =>
  z.string().trim().max(max).nullable().optional().transform((v) => (v === undefined ? undefined : v || null));
export const itemCreateSchema = z.object({
  text: z.string().trim().min(2).max(300),
  section: optionalText(120),
  detail: optionalText(1000),
});
export const itemUpdateSchema = z.object({
  text: z.string().trim().min(2).max(300).optional(),
  section: optionalText(120),
  detail: optionalText(1000),
  isActive: z.boolean().optional(),
});
export const itemReorderSchema = z.object({ itemIds: z.array(z.string()).min(1) });

/** Passwords set by people: no leading/trailing spaces (a common copy-paste error that makes sign-in fail). */
const newPassword = z
  .string()
  .min(10, "At least 10 characters")
  .max(200)
  .refine((v) => v === v.trim(), "Remove spaces at the start or end of the password");

export const userCreateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email(),
  role: z.enum(["ADMIN", "MEMBER", "VIEWER"]),
  password: newPassword,
  stageIds: z.array(z.string()).default([]),
});

export const userUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  email: z.string().trim().toLowerCase().email().optional(),
  role: z.enum(["ADMIN", "MEMBER", "VIEWER"]).optional(),
  active: z.boolean().optional(),
  canManageContent: z.boolean().optional(),
  password: newPassword.optional(),
  stageIds: z.array(z.string()).optional(),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: newPassword,
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match" })
  .refine((v) => v.newPassword !== v.currentPassword, { path: ["newPassword"], message: "Choose a password different from the current one" });

export const categoryNameSchema = z.object({ name: z.string().trim().min(2, "Name is too short").max(80) });
export const reorderIdsSchema = z.object({ ids: z.array(z.string().min(1)).min(1) });
