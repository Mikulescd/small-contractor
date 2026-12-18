import { z } from "zod";

import { hasSwitch, SWITCHABLE_PERMISSIONS, SWITCHABLE_ROLES } from "@/lib/auth/permissions";

export const rolePermissionSchema = z
  .object({
    role: z.enum(SWITCHABLE_ROLES),
    permission: z.enum(SWITCHABLE_PERMISSIONS),
    allowed: z.boolean(),
  })
  .refine((v) => hasSwitch(v.role, v.permission));
export type RolePermissionInput = z.infer<typeof rolePermissionSchema>;

/** "a.example/x" → "https://a.example/x". Blank stays blank; null if it isn't a web address. */
export function normalizeWebAddress(input: string): string | null {
  const text = input.trim();
  if (!text) return "";
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(withScheme);
    const isWeb = url.protocol === "https:" || url.protocol === "http:";
    return isWeb && url.hostname.includes(".") && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export const trainingLinkSchema = z.object({
  url: z
    .string()
    .max(1000, "That address is too long")
    .refine((v) => normalizeWebAddress(v) !== null, "Enter a web address, like https://training.example.com"),
});
export type TrainingLinkInput = z.infer<typeof trainingLinkSchema>;

const guid = (what: string) =>
  z
    .string()
    .trim()
    .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, `Copy the whole ${what} from DocuSign`);

/** The non-secret part, stored in integration_credentials.config. */
export const docusignConfigSchema = z.object({
  environment: z.enum(["demo", "production"]),
  accountId: guid("API account ID"),
  integrationKey: guid("integration key"),
  userId: guid("user ID"),
});
export type DocusignConfig = z.infer<typeof docusignConfigSchema>;

export const docusignSchema = docusignConfigSchema.extend({
  /** Blank = keep the saved key. */
  privateKey: z
    .string()
    .trim()
    .max(10_000, "That key is too long")
    .refine(
      (v) => !v || /^-----BEGIN (RSA )?PRIVATE KEY-----[\s\S]+-----END (RSA )?PRIVATE KEY-----$/.test(v),
      "Paste the whole private key, including the BEGIN and END lines",
    ),
});
export type DocusignInput = z.infer<typeof docusignSchema>;
