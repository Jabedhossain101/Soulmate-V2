"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { AlertCircle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import {
  completePendingGoogleRedirect,
  loginWithEmailAndPassword,
  signInWithGoogleOAuth,
} from "@/features/auth/auth-client";
import { AUTH_ME_QUERY_KEY } from "@/features/auth/use-auth";
import { ApiClientError } from "@/lib/api-client";
import { isFirebaseClientConfigured } from "@/lib/firebase/client";
import { sanitizeReturnUrl } from "@/lib/security/redirect";
import { loginFormSchema, type LoginFormInput } from "@/schemas/auth.schema";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const returnUrl = sanitizeReturnUrl(searchParams.get("returnUrl"), "/dashboard");
  const sessionReason = searchParams.get("reason");
  const firebaseReady = isFirebaseClientConfigured();

  const [serverError, setServerError] = useState<string | null>(null);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormInput>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  // Complete Google OAuth redirect result on mobile/popup-blocked browsers
  useEffect(() => {
    let active = true;
    completePendingGoogleRedirect()
      .then((session) => {
        if (!active || !session) return;
        queryClient.clear();
        queryClient.setQueryData(AUTH_ME_QUERY_KEY, session.user);
        toast.success("Signed in successfully.");
        router.replace(session.user.emailVerified ? returnUrl : "/verify-email");
        router.refresh();
      })
      .catch((error: unknown) => {
        if (!active) return;
        setServerError(error instanceof Error ? error.message : "Google sign-in could not complete.");
      });
    return () => {
      active = false;
    };
  }, [queryClient, returnUrl, router]);

  async function onSubmit(values: LoginFormInput) {
    setServerError(null);

    if (!firebaseReady) {
      setServerError(
        "Authentication provider is not configured in this environment. Configure Firebase credentials or the Auth Emulator."
      );
      return;
    }

    try {
      const session = await loginWithEmailAndPassword(values);
      queryClient.clear();
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, session.user);
      toast.success("Welcome back.");
      router.replace(session.user.emailVerified ? returnUrl : "/verify-email");
      router.refresh();
    } catch (error: unknown) {
      if (error instanceof ApiClientError && error.status === 403) {
        router.replace("/account-status?status=restricted");
        return;
      }
      setServerError(error instanceof Error ? error.message : "Sign-in failed. Please try again.");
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
      toast.success("Signed in with Google.");
      router.replace(result.user.emailVerified ? returnUrl : "/verify-email");
      router.refresh();
    } catch (error: unknown) {
      if (error instanceof ApiClientError && error.status === 403) {
        router.replace("/account-status?status=restricted");
        return;
      }
      setServerError(error instanceof Error ? error.message : "Google sign-in failed.");
    } finally {
      setIsGoogleLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      {sessionReason === "expired" ? (
        <div
          role="status"
          className="rounded-lg border border-warning/30 bg-accent-soft px-3.5 py-2.5 text-xs text-foreground"
        >
          Your session expired for your security. Please sign in again to continue.
        </div>
      ) : null}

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
        <FormField id="login-email" label="Email address" required error={errors.email?.message}>
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "login-email-error" : undefined}
            {...register("email")}
          />
        </FormField>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="login-password" className="text-sm font-medium text-foreground">
              Password <span className="text-destructive">*</span>
            </label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-primary hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="login-password"
            autoComplete="current-password"
            placeholder="Enter your password"
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? "login-password-error" : undefined}
            {...register("password")}
          />
          {errors.password ? (
            <p id="login-password-error" role="alert" className="text-xs font-medium text-destructive">
              {errors.password.message}
            </p>
          ) : null}
        </div>

        <Button
          type="submit"
          className="w-full h-11 font-medium"
          disabled={isSubmitting || isGoogleLoading}
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Signing in…</span>
            </>
          ) : (
            <span>Sign In</span>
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
        disabled={isSubmitting}
      />
    </div>
  );
}
