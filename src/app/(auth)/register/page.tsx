import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { RegisterForm } from "@/features/auth/register-form";

export const metadata: Metadata = {
  title: "Create Account",
  description: "Create your secure Soulmate account.",
};

export default function RegisterPage() {
  return (
    <AuthShell
      title="Begin your journey"
      subtitle="Create your verified member account to build your biodata with full privacy control."
      footer={
        <p>
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-primary hover:underline">
            Sign in
          </Link>
        </p>
      }
    >
      <RegisterForm />
    </AuthShell>
  );
}
