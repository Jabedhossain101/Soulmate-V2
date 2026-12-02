"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { PasswordInput, PasswordStrengthMeter } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import {
  completePasswordReset,
  validatePasswordResetCode,
} from "@/features/auth/auth-client";
import { isFirebaseClientConfigured } from "@/lib/firebase/client";
import { resetPasswordSchema, type ResetPasswordInput } from "@/schemas/auth.schema";

type CodeStatus = "checking" | "valid" | "invalid" | "completed";

export function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const oobCode = searchParams.get("oobCode")?.trim() ?? "";
  const firebaseReady = isFirebaseClientConfigured();

  const [codeStatus, setCodeStatus] = useState<CodeStatus>(() =>
    oobCode && firebaseReady ? "checking" : "invalid"
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(() => {
    if (!oobCode) {
      return "This password reset link is missing a verification code. Please request a fresh reset link.";
    }
    if (!firebaseReady) {
      return "Password reset requires Firebase Authentication configuration in this environment.";
    }
    return null;
  });

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const watchedPassword = useWatch({ control, name: "password" }) ?? "";

  useEffect(() => {
    if (!oobCode || !firebaseReady) {
      return;
    }

    let active = true;
    validatePasswordResetCode(oobCode)
      .then(() => {
        if (active) {
          setCodeStatus("valid");
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setCodeStatus("invalid");
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "This password reset link is invalid or has expired."
          );
        }
      });

    return () => {
      active = false;
    };
  }, [firebaseReady, oobCode]);

  async function onSubmit(values: ResetPasswordInput) {
    setErrorMessage(null);
    try {
      await completePasswordReset(oobCode, values.password);
      setCodeStatus("completed");
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : "Could not update your password. Please retry."
      );
    }
  }

  if (codeStatus === "checking") {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">Verifying your reset link…</p>
      </div>
    );
  }

  if (codeStatus === "completed") {
    return (
      <div className="space-y-5">
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-success/30 bg-success/5 p-4 text-sm text-foreground"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold">Password updated</p>
            <p className="text-muted-foreground">
              Your password has been reset securely. You may now sign in with your new password.
            </p>
          </div>
        </div>
        <Button asChild className="w-full h-11">
          <Link href="/login">Continue to Sign In</Link>
        </Button>
      </div>
    );
  }

  if (codeStatus === "invalid") {
    return (
      <div className="space-y-5">
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage ?? "This reset link is invalid or has expired."}</span>
        </div>
        <div className="flex flex-col gap-2.5">
          <Button asChild className="w-full h-11">
            <Link href="/forgot-password">Request a New Reset Link</Link>
          </Button>
          <Button asChild variant="outline" className="w-full h-11">
            <Link href="/login">Return to Sign In</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/5 px-3.5 py-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <FormField
          id="reset-password"
          label="New password"
          required
          error={errors.password?.message}
        >
          <PasswordInput
            id="reset-password"
            autoComplete="new-password"
            placeholder="Create a strong new password"
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? "reset-password-error" : undefined}
            {...register("password")}
          />
          <PasswordStrengthMeter password={watchedPassword} />
        </FormField>

        <FormField
          id="reset-confirm-password"
          label="Confirm new password"
          required
          error={errors.confirmPassword?.message}
        >
          <PasswordInput
            id="reset-confirm-password"
            autoComplete="new-password"
            placeholder="Re-enter your new password"
            aria-invalid={Boolean(errors.confirmPassword)}
            aria-describedby={
              errors.confirmPassword ? "reset-confirm-password-error" : undefined
            }
            {...register("confirmPassword")}
          />
        </FormField>

        <Button type="submit" className="w-full h-11 font-medium" disabled={isSubmitting}>
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Updating password…</span>
            </>
          ) : (
            <span>Save New Password</span>
          )}
        </Button>
      </form>
    </div>
  );
}
