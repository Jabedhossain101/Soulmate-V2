"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Loader2, MailCheck, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { SessionActions } from "@/components/auth/session-actions";
import { Button } from "@/components/ui/button";
import {
  applyVerificationActionCode,
  refreshVerificationSession,
  resendVerificationEmail,
} from "@/features/auth/auth-client";
import { AUTH_ME_QUERY_KEY, useCurrentUser } from "@/features/auth/use-auth";
import { isFirebaseClientConfigured } from "@/lib/firebase/client";

const RESEND_COOLDOWN_SECONDS = 60;

export function VerifyEmailPanel() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const oobCode = searchParams.get("oobCode")?.trim() ?? "";
  const firebaseReady = isFirebaseClientConfigured();
  const { data: user, refetch } = useCurrentUser({ enabled: !oobCode });

  const [actionState, setActionState] = useState<"idle" | "verifying" | "verified" | "error">(() => {
    if (!oobCode) return "idle";
    return firebaseReady ? "verifying" : "error";
  });
  const [feedbackError, setFeedbackError] = useState<string | null>(() =>
    oobCode && !firebaseReady
      ? "Email verification links require Firebase configuration."
      : null
  );
  const [cooldown, setCooldown] = useState(0);
  const [isSending, setIsSending] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Process incoming Firebase verification action link
  useEffect(() => {
    if (!oobCode || !firebaseReady) {
      return;
    }

    let active = true;
    applyVerificationActionCode(oobCode)
      .then(async () => {
        if (!active) return;
        await queryClient.invalidateQueries({ queryKey: AUTH_ME_QUERY_KEY });
        setActionState("verified");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setActionState("error");
        setFeedbackError(
          error instanceof Error
            ? error.message
            : "This verification link is invalid or has expired."
        );
      });

    return () => {
      active = false;
    };
  }, [firebaseReady, oobCode, queryClient]);

  // Resend cooldown timer
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  async function handleResend() {
    setFeedbackError(null);
    setIsSending(true);
    try {
      await resendVerificationEmail();
      setCooldown(RESEND_COOLDOWN_SECONDS);
      toast.success("Verification email sent. Please inspect your inbox.");
    } catch (error: unknown) {
      setFeedbackError(
        error instanceof Error ? error.message : "Could not resend verification email."
      );
    } finally {
      setIsSending(false);
    }
  }

  async function handleRefreshStatus() {
    setFeedbackError(null);
    setIsRefreshing(true);
    try {
      const refreshed = await refreshVerificationSession();
      if (refreshed?.user.emailVerified) {
        queryClient.setQueryData(AUTH_ME_QUERY_KEY, refreshed.user);
        toast.success("Email verification confirmed.");
        router.replace("/dashboard");
        router.refresh();
        return;
      }

      const result = await refetch();
      if (result.data?.emailVerified) {
        toast.success("Email verification confirmed.");
        router.replace("/dashboard");
        router.refresh();
        return;
      }

      toast.info("Your email is not marked verified yet. Please click the link sent to your inbox.");
    } catch (error: unknown) {
      setFeedbackError(
        error instanceof Error ? error.message : "Unable to refresh verification status."
      );
    } finally {
      setIsRefreshing(false);
    }
  }

  if (actionState === "verifying") {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">Confirming your email verification link…</p>
      </div>
    );
  }

  if (actionState === "verified" || user?.emailVerified) {
    return (
      <div className="space-y-5">
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-success/30 bg-success/5 p-4 text-sm text-foreground"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold">Email verified</p>
            <p className="text-muted-foreground">
              Your email address is verified. You now have full access to Soulmate member features.
            </p>
          </div>
        </div>
        <Button asChild className="w-full h-11">
          <Link href="/dashboard">Continue to Dashboard</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-xl border border-accent/35 bg-accent-soft p-4 text-sm text-foreground">
        <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-semibold">Verification required for full access</p>
          <p className="text-muted-foreground leading-relaxed">
            {user?.email
              ? `We sent a verification link to ${user.email}. Sensitive matrimonial actions remain restricted until your email is verified.`
              : "Please click the verification link sent to your email address to unlock full member capabilities."}
          </p>
        </div>
      </div>

      {feedbackError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/5 px-3.5 py-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedbackError}</span>
        </div>
      ) : null}

      <div className="space-y-3">
        <Button
          type="button"
          className="w-full h-11"
          onClick={handleRefreshStatus}
          disabled={isRefreshing}
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>{isRefreshing ? "Checking status…" : "I Have Verified My Email"}</span>
        </Button>

        <Button
          type="button"
          variant="outline"
          className="w-full h-11"
          onClick={handleResend}
          disabled={isSending || cooldown > 0 || !firebaseReady}
        >
          <span>
            {cooldown > 0
              ? `Resend available in ${cooldown}s`
              : isSending
                ? "Sending email…"
                : "Resend Verification Email"}
          </span>
        </Button>

        <Button asChild variant="ghost" className="w-full">
          <Link href="/dashboard">Continue to Limited Dashboard</Link>
        </Button>
      </div>

      <div className="border-t border-border pt-4">
        <SessionActions showLogoutAll={false} />
      </div>
    </div>
  );
}
