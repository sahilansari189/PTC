import { z } from "zod";
import { forms } from "./data";
const required = z.string().trim().min(2).max(3000);
const url = z
  .union([z.literal(""), z.url({ protocol: /^https?$/ }).max(2048)])
  .optional();
export const schema = z.object({
  type: z.enum(forms),
  name: required,
  email: z.email().max(254),
  role: z.string().trim().max(3000),
  interests: required,
  company: z.string().max(3000).optional(),
  phone: z
    .string()
    .regex(/^$|^\+?[0-9 -]{8,18}$/)
    .optional(),
  showEmail: z.boolean().optional(),
  github: url.refine(
    (v) => !v || /^https:\/\/(www\.)?github\.com\/[a-z0-9-]+\/?$/i.test(v),
    "Enter your GitHub profile URL",
  ),
  linkedin: url.refine(
    (v) =>
      !v ||
      /^https:\/\/([a-z]+\.)?linkedin\.com\/in\/[a-z0-9_-]+\/?([?#].*)?$/i.test(
        v,
      ),
    "Enter your LinkedIn profile URL",
  ),
  volunteer: z.boolean(),
  speaker: z.boolean(),
  consent: z.boolean(),
  public: z.boolean(),
}).strict();
export const submissionSchema = schema.superRefine((value, ctx) => {
  if (value.type === "contact") return;
  if (value.role.length < 2)
    ctx.addIssue({
      code: "custom",
      path: ["role"],
      message: "Enter your current role.",
    });
  if (!value.consent)
    ctx.addIssue({
      code: "custom",
      path: ["consent"],
      message: "Consent required",
    });
});
export const contactSchema = schema
  .pick({ name: true, email: true, interests: true })
  .extend({ type: z.literal("contact") }).strict();
export type Submission = z.infer<typeof schema>;
