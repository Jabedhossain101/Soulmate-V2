import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoadingSpinner } from "@/components/shared/loading-spinner";
import { ResetPasswordForm } from "@/features/auth/reset-password-form";

export const metadata: Metadata = {
  title: "Set New Password",
  description: "Choose a new strong password for your Soulmate account.",
};

export default function ResetPasswordPage() {
  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Select a strong password you do not use on other websites."
      footer={
        <p>
          Need a new link?{" "}
          <Link href="/forgot-password" className="font-semibold text-primary hover:underline">
            Request password reset
          </Link>
        </p>
      }
    >
      <Suspense fallback={<LoadingSpinner label="Verifying reset link…" />}>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
