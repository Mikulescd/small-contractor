import { z } from "zod";

export const PASSWORD_MIN_LENGTH = 8;

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address"));

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password"),
});
export type LoginInput = z.infer<typeof loginSchema>;

/** Choosing a password: typed twice. Shared by signup and password reset. */
const newPasswordFields = {
  password: z
    .string()
    .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`)
    .max(72, "Password is too long"),
  confirmPassword: z.string().min(1, "Enter your password again"),
};

const passwordsMatch = (v: { password: string; confirmPassword: string }) =>
  v.confirmPassword === "" || v.password === v.confirmPassword;

const passwordsMatchOptions = {
  message: "Passwords don't match",
  path: ["confirmPassword"],
  // Zod skips object checks when any field fails; still compare whenever both are strings,
  // so the mismatch shows alongside other errors (e.g. a blank name).
  when: ({ value }: { value: unknown }) => {
    const v = value as { password?: unknown; confirmPassword?: unknown };
    return typeof v.password === "string" && typeof v.confirmPassword === "string";
  },
};

export const signupSchema = z
  .object({
    fullName: z.string().trim().min(1, "Enter your name").max(100, "Name is too long"),
    email,
    ...newPasswordFields,
  })
  .refine(passwordsMatch, passwordsMatchOptions);
export type SignupInput = z.infer<typeof signupSchema>;

export const forgotPasswordSchema = z.object({ email });
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const newPasswordSchema = z.object(newPasswordFields).refine(passwordsMatch, passwordsMatchOptions);
export type NewPasswordInput = z.infer<typeof newPasswordSchema>;

export const onboardingSchema = z.object({
  companyName: z.string().trim().min(1, "Enter your company name").max(120, "Company name is too long"),
  fullName: z.string().trim().min(1, "Enter your name").max(100, "Name is too long"),
});
export type OnboardingInput = z.infer<typeof onboardingSchema>;
