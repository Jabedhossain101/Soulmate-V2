import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { SessionActions } from "@/components/auth/session-actions";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Account Status",
  description: "Account access status information.",
};

export default function AccountStatusPage() {
  return (
    <AuthShell
      title="Account access restricted"
      subtitle="Your account is currently suspended, banned, or deactivated and cannot access member services."
    >
      <div className="space-y-5">
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-foreground"
        >
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-destructive" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold">Access unavailable</p>
            <p className="text-muted-foreground leading-relaxed">
              For member safety, restricted or deactivated accounts cannot establish or maintain
              active sessions. If you believe this is an error, please contact Soulmate Support.
            </p>
          </div>
        </div>

        <Suspense fallback={null}>
          <SessionActions showLogoutAll={false} />
        </Suspense>

        <Button asChild variant="ghost" className="w-full">
          <Link href="/">Return to Home</Link>
        </Button>
      </div>
    </AuthShell>
  );
}
