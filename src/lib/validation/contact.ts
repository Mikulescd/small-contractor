import { z } from "zod";

/** Optional text: trimmed; empty string allowed (stored as null). */
const optionalText = (max: number, label: string) =>
  z.string().trim().max(max, `${label} is too long`);

export const phone = optionalText(30, "Phone").refine(
  (v) => v === "" || v.replace(/\D/g, "").length >= 7,
  "Enter a phone number with at least 7 digits",
);

export const email = z
  .string()
  .trim()
  .toLowerCase()
  .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email address");

export const CONTACT_KINDS = ["person", "business"] as const;

/** Common lead sources, offered as suggestions. Any text is allowed. */
export const SUGGESTED_SOURCES = ["Referral", "Door knock", "Website", "Storm", "Repeat customer", "Yard sign", "Other"];

export const contactSchema = z
  .object({
    kind: z.enum(CONTACT_KINDS),
    firstName: optionalText(100, "First name"),
    lastName: optionalText(100, "Last name"),
    businessName: optionalText(150, "Business name"),
    email,
    phone,
    source: optionalText(50, "Source"),
    notes: optionalText(5000, "Notes"),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "person" && !v.firstName && !v.lastName) {
      ctx.addIssue({ code: "custom", path: ["firstName"], message: "Enter a first or last name" });
    }
    if (v.kind === "business" && !v.businessName) {
      ctx.addIssue({ code: "custom", path: ["businessName"], message: "Enter the business name" });
    }
  });
export type ContactInput = z.infer<typeof contactSchema>;

export const propertySchema = z.object({
  street: z.string().trim().min(1, "Enter the street address").max(200, "Street is too long"),
  city: optionalText(100, "City"),
  state: optionalText(50, "State"),
  zip: optionalText(20, "ZIP"),
});
export type PropertyInput = z.infer<typeof propertySchema>;

/** New-contact form: contact plus an optional first address. */
export const newContactSchema = z
  .object({
    contact: contactSchema,
    address: z.object({
      street: optionalText(200, "Street"),
      city: optionalText(100, "City"),
      state: optionalText(50, "State"),
      zip: optionalText(20, "ZIP"),
    }),
  })
  .superRefine((v, ctx) => {
    const { street, city, state, zip } = v.address;
    if (!street && (city || state || zip)) {
      ctx.addIssue({ code: "custom", path: ["address", "street"], message: "Enter the street address" });
    }
  });
export type NewContactInput = z.infer<typeof newContactSchema>;

export const EMPTY_CONTACT: ContactInput = {
  kind: "person",
  firstName: "",
  lastName: "",
  businessName: "",
  email: "",
  phone: "",
  source: "",
  notes: "",
};

export const EMPTY_PROPERTY: PropertyInput = { street: "", city: "", state: "", zip: "" };

/** "" → null for nullable DB columns. */
export function nullIfEmpty(value: string): string | null {
  return value === "" ? null : value;
}
