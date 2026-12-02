import { z } from "zod";
import { emailSchema } from "@/schemas/common";

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

export const strongPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH, `Password must be at most ${PASSWORD_MAX_LENGTH} characters`)
  .refine((val) => /[a-z]/.test(val), "Password must include at least one lowercase letter")
  .refine((val) => /[A-Z]/.test(val), "Password must include at least one uppercase letter")
  .refine((val) => /\d/.test(val), "Password must include at least one number")
  .refine(
    (val) => /[^A-Za-z0-9]/.test(val),
    "Password must include at least one special character"
  );

export const registerFormSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(100, "Full name must be at most 100 characters"),
    email: emailSchema,
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const loginFormSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1, "Password is required").max(PASSWORD_MAX_LENGTH),
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    email: emailSchema,
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, "Please confirm your new password"),
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

/**
 * Strict server-side payload for POST /api/auth/session.
 * Explicitly rejects role, uid, accountStatus, membershipTier, or other privileged fields.
 */
export const sessionExchangeSchema = z
  .object({
    idToken: z
      .string()
      .trim()
      .min(20, "A valid Firebase ID token is required")
      .max(8192, "Authentication token exceeds maximum allowed size"),
    displayName: z.string().trim().min(2).max(100).optional(),
  })
  .strict();

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: "Weak" | "Fair" | "Good" | "Strong";
  checks: {
    minLength: boolean;
    hasLowercase: boolean;
    hasUppercase: boolean;
    hasNumber: boolean;
    hasSpecial: boolean;
  };
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const checks = {
    minLength: password.length >= PASSWORD_MIN_LENGTH,
    hasLowercase: /[a-z]/.test(password),
    hasUppercase: /[A-Z]/.test(password),
    hasNumber: /\d/.test(password),
    hasSpecial: /[^A-Za-z0-9]/.test(password),
  };

  const passedCount = Object.values(checks).filter(Boolean).length;
  if (passedCount <= 2) {
    return { score: passedCount === 0 ? 0 : 1, label: "Weak", checks };
  }
  if (passedCount === 3) {
    return { score: 2, label: "Fair", checks };
  }
  if (passedCount === 4) {
    return { score: 3, label: "Good", checks };
  }
  return { score: 4, label: "Strong", checks };
}

export type RegisterFormInput = z.infer<typeof registerFormSchema>;
export type LoginFormInput = z.infer<typeof loginFormSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type SessionExchangeInput = z.infer<typeof sessionExchangeSchema>;
