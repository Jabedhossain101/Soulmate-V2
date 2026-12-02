"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";
import { PasswordInput, PasswordStrengthMeter } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import {
  registerWithEmailAndPassword,
  RegistrationSyncError,
  retryPendingRegistrationSync,
  signInWithGoogleOAuth,
} from "@/features/auth/auth-client";
import { AUTH_ME_QUERY_KEY } from "@/features/auth/use-auth";
import { isFirebaseClientConfigured } from "@/lib/firebase/client";
import { registerFormSchema, type RegisterFormInput } from "@/schemas/auth.schema";

export function RegisterForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const firebaseReady = isFirebaseClientConfigured();

  const [serverError, setServerError] = useState<string | null>(null);
  const [needsSyncRetry, setNeedsSyncRetry] = useState(false);
  const [isRetryingSync, setIsRetryingSync] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  const {
    register,
    handleSubmit,
    control,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormInput>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: {
      displayName: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  });

  const watchedPassword = useWatch({ control, name: "password" }) ?? "";

  async function onSubmit(values: RegisterFormInput) {
    setServerError(null);
    setNeedsSyncRetry(false);

    if (!firebaseReady) {
      setServerError(
        "Authentication provider is not configured in this environment. Configure Firebase credentials or the Auth Emulator."
      );
      return;
    }

    try {
      const session = await registerWithEmailAndPassword({
        displayName: values.displayName,
        email: values.email,
        password: values.password,
      });
      queryClient.clear();
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, session.user);
      toast.success("Account created. Please verify your email address.");
      router.replace(session.user.emailVerified ? "/dashboard" : "/verify-email");
      router.refresh();
    } catch (error: unknown) {
      if (error instanceof RegistrationSyncError) {
        setNeedsSyncRetry(true);
      }
      setServerError(
        error instanceof Error ? error.message : "Registration could not be completed."
      );
    }
  }

  async function handleRetrySync() {
    setServerError(null);
    setIsRetryingSync(true);
    try {
      const session = await retryPendingRegistrationSync(getValues("displayName"));
      queryClient.clear();
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, session.user);
      setNeedsSyncRetry(false);
      toast.success("Account synchronization completed.");
      router.replace(session.user.emailVerified ? "/dashboard" : "/verify-email");
      router.refresh();
    } catch (error: unknown) {
      setServerError(
        error instanceof Error ? error.message : "Synchronization retry failed. Please try again."
      );
    } finally {
      setIsRetryingSync(false);
    }
  }

  async function handleGoogleSignIn() {
    setServerError(null);
    if (!firebaseReady) {
      setServerError(
        "Google sign-in requires Firebase Authentication configuration in this environment."
      );
      return;
    }

    setIsGoogleLoading(true);
    try {
      const result = await signInWithGoogleOAuth();
      if (result === "redirected") {
        return;
      }
      queryClient.clear();
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, result.user);
      toast.success("Account ready.");
      router.replace(result.user.emailVerified ? "/dashboard" : "/verify-email");
      router.refresh();
    } catch (error: unknown) {
      setServerError(error instanceof Error ? error.message : "Google sign-in failed.");
    } finally {
      setIsGoogleLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      {serverError ? (
        <div
          role="alert"
          className="space-y-2.5 rounded-lg border border-destructive/30 bg-destructive/5 px-3.5 py-3 text-sm text-destructive"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{serverError}</span>
          </div>
          {needsSyncRetry ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleRetrySync}
              disabled={isRetryingSync}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isRetryingSync ? "Retrying setup…" : "Retry Account Setup"}</span>
            </Button>
          ) : null}
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <FormField
          id="register-display-name"
          label="Full name"
          required
          error={errors.displayName?.message}
        >
          <Input
            id="register-display-name"
            type="text"
            autoComplete="name"
            placeholder="Your full name"
            aria-invalid={Boolean(errors.displayName)}
            aria-describedby={errors.displayName ? "register-display-name-error" : undefined}
            {...register("displayName")}
          />
        </FormField>

        <FormField
          id="register-email"
          label="Email address"
          required
          error={errors.email?.message}
        >
          <Input
            id="register-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "register-email-error" : undefined}
            {...register("email")}
          />
        </FormField>

        <FormField
          id="register-password"
          label="Password"
          required
          error={errors.password?.message}
        >
          <PasswordInput
            id="register-password"
            autoComplete="new-password"
            placeholder="Create a strong password"
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? "register-password-error" : undefined}
            {...register("password")}
          />
          <PasswordStrengthMeter password={watchedPassword} />
        </FormField>

        <FormField
          id="register-confirm-password"
          label="Confirm password"
          required
          error={errors.confirmPassword?.message}
        >
          <PasswordInput
            id="register-confirm-password"
            autoComplete="new-password"
            placeholder="Re-enter your password"
            aria-invalid={Boolean(errors.confirmPassword)}
            aria-describedby={
              errors.confirmPassword ? "register-confirm-password-error" : undefined
            }
            {...register("confirmPassword")}
          />
        </FormField>

        <Button
          type="submit"
          className="w-full h-11 font-medium"
          disabled={isSubmitting || isGoogleLoading || isRetryingSync}
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Creating account…</span>
            </>
          ) : (
            <span>Create Account</span>
          )}
        </Button>
      </form>

      <div className="relative py-1">
        <div className="absolute inset-0 flex items-center" aria-hidden="true">
          <div className="w-full border-t border-border" />
        </div>
        <div className="relative flex justify-center text-xs uppercase tracking-wider">
          <span className="bg-card px-3 text-muted-foreground">or</span>
        </div>
      </div>

      <GoogleAuthButton
        onClick={handleGoogleSignIn}
        isLoading={isGoogleLoading}
        disabled={isSubmitting || isRetryingSync}
        label="Sign up with Google"
      />
    </div>
  );
}
