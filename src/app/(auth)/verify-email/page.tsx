import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoadingSpinner } from "@/components/shared/loading-spinner";
import { VerifyEmailPanel } from "@/features/auth/verify-email-panel";

export const metadata: Metadata = {
  title: "Verify Email",
  description: "Verify your email address to unlock full Soulmate access.",
};

export default function VerifyEmailPage() {
  return (
    <AuthShell
      title="Verify your email"
      subtitle="Confirming your email protects member trust and unlocks biodata and connection features."
    >
      <Suspense fallback={<LoadingSpinner label="Checking verification status…" />}>
        <VerifyEmailPanel />
      </Suspense>
    </AuthShell>
  );
}
