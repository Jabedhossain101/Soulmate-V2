"use client";

import { useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { requestPasswordRecovery } from "@/features/auth/auth-client";
import { isFirebaseClientConfigured } from "@/lib/firebase/client";
import { forgotPasswordSchema, type ForgotPasswordInput } from "@/schemas/auth.schema";

export function ForgotPasswordForm() {
  const firebaseReady = isFirebaseClientConfigured();
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  async function onSubmit(values: ForgotPasswordInput) {
    setServerError(null);
    if (!firebaseReady) {
      setServerError(
        "Password recovery requires Firebase Authentication configuration in this environment."
      );
      return;
    }

    try {
      await requestPasswordRecovery(values.email);
      setSubmitted(true);
    } catch (error: unknown) {
      setServerError(
        error instanceof Error
          ? error.message
          : "Unable to process password recovery right now. Please try again later."
      );
    }
  }

  if (submitted) {
    return (
      <div className="space-y-5">
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-success/30 bg-success/5 p-4 text-sm text-foreground"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold">Check your email</p>
            <p className="text-muted-foreground leading-relaxed">
              If an account is associated with that email address, we have sent a password reset
              link. Please inspect your inbox and spam folder.
            </p>
          </div>
        </div>
        <Button asChild variant="outline" className="w-full h-11">
          <Link href="/login">Return to Sign In</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {serverError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/5 px-3.5 py-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <FormField
          id="forgot-email"
          label="Email address"
          required
          hint="Enter the email address associated with your Soulmate account."
          error={errors.email?.message}
        >
          <Input
            id="forgot-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "forgot-email-error" : "forgot-email-hint"}
            {...register("email")}
          />
        </FormField>

        <Button type="submit" className="w-full h-11 font-medium" disabled={isSubmitting}>
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Sending reset link…</span>
            </>
          ) : (
            <span>Send Password Reset Link</span>
          )}
        </Button>
      </form>
    </div>
  );
}
