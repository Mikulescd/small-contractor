import { z } from "zod";

export const PASSWORD_MIN_LENGTH = 8;

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address"));

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password"),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const signupSchema = z
  .object({
    fullName: z.string().trim().min(1, "Enter your name").max(100, "Name is too long"),
    email,
    password: z
      .string()
      .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`)
      .max(72, "Password is too long"),
    confirmPassword: z.string().min(1, "Enter your password again"),
  })
  .refine((v) => v.confirmPassword === "" || v.password === v.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
    // Zod skips object checks when any field fails; still compare whenever both are strings,
    // so the mismatch shows alongside other errors (e.g. a blank name).
    when: ({ value }) => {
      const v = value as { password?: unknown; confirmPassword?: unknown };
      return typeof v.password === "string" && typeof v.confirmPassword === "string";
    },
  });
export type SignupInput = z.infer<typeof signupSchema>;

export const onboardingSchema = z.object({
  companyName: z.string().trim().min(1, "Enter your company name").max(120, "Company name is too long"),
  fullName: z.string().trim().min(1, "Enter your name").max(100, "Name is too long"),
});
export type OnboardingInput = z.infer<typeof onboardingSchema>;
