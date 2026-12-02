import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, MailCheck, ShieldCheck } from "lucide-react";
import { SessionActions } from "@/components/auth/session-actions";
import { LoadingSpinner } from "@/components/shared/loading-spinner";
import { Button } from "@/components/ui/button";
import { getSessionContext, toUserProfileDto } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Account Settings",
  description: "Protected account security and session settings.",
};

async function SettingsContent() {
  await connection();
  const session = await getSessionContext();

  if (session.status === "unauthenticated") {
    const suffix =
      session.reason === "invalid_or_revoked_cookie" ? "&reason=expired" : "";
    redirect(`/login?returnUrl=%2Fdashboard%2Fsettings${suffix}`);
  }

  if (session.status !== "authenticated") {
    redirect(`/account-status?status=${session.status}`);
  }

  const user = toUserProfileDto(session.user);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-10 sm:px-6">
      <div className="space-y-2 border-b border-border pb-6">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Dashboard</span>
        </Link>
        <h1 className="font-serif text-3xl font-semibold text-foreground">Account Security</h1>
        <p className="text-sm text-muted-foreground">
          Review your verified identity attributes and manage active sessions.
        </p>
      </div>

      <section className="rounded-xl border border-border bg-card p-6 space-y-4">
        <div className="flex items-center gap-2 text-foreground">
          <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
          <h2 className="font-serif text-xl font-semibold">Identity Summary</h2>
        </div>

        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Full Name</dt>
            <dd className="font-medium text-foreground">{user.displayName}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Email Address</dt>
            <dd className="font-medium text-foreground">{user.email}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Email Verification</dt>
            <dd className="font-medium text-foreground">
              {user.emailVerified ? "Verified" : "Pending verification"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Last Sign-In</dt>
            <dd className="font-medium text-foreground">
              {user.lastLoginAt ? new Date(user.lastLoginAt).toUTCString() : "Current session"}
            </dd>
          </div>
        </dl>

        {!user.emailVerified ? (
          <Button asChild size="sm" variant="outline">
            <Link href="/verify-email">
              <MailCheck className="h-4 w-4" aria-hidden="true" />
              <span>Complete Email Verification</span>
            </Link>
          </Button>
        ) : null}
      </section>

      <section className="rounded-xl border border-border bg-card p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="font-serif text-xl font-semibold text-foreground">Active Sessions</h2>
          <p className="text-sm text-muted-foreground">
            Sign out of this browser only, or revoke all Firebase sessions across every signed-in
            device immediately.
          </p>
        </div>
        <SessionActions />
      </section>
    </div>
  );
}

export default function DashboardSettingsPage() {
  return (
    <main id="main-content" className="flex flex-1 flex-col bg-background">
      <Suspense
        fallback={
          <div className="flex flex-1 items-center justify-center py-24">
            <LoadingSpinner label="Loading security settings…" />
          </div>
        }
      >
        <SettingsContent />
      </Suspense>
    </main>
  );
}
