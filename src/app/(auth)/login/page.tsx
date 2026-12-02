import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoadingSpinner } from "@/components/shared/loading-spinner";
import { LoginForm } from "@/features/auth/login-form";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in securely to your Soulmate account.",
};

export default function LoginPage() {
  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to access your biodata, connections, and private settings."
      footer={
        <p>
          New to Soulmate?{" "}
          <Link href="/register" className="font-semibold text-primary hover:underline">
            Create an account
          </Link>
        </p>
      }
    >
      <Suspense fallback={<LoadingSpinner label="Loading sign-in form…" />}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
