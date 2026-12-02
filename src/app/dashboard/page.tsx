import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import {
  AlertTriangle,
  BadgeCheck,
  Lock,
  Settings,
  Shield,
  User as UserIcon,
} from "lucide-react";
import { SessionActions } from "@/components/auth/session-actions";
import { LoadingSpinner } from "@/components/shared/loading-spinner";
import { Button } from "@/components/ui/button";
import { getSessionContext, toUserProfileDto } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Member Dashboard",
  description: "Protected member dashboard shell.",
};

async function DashboardContent() {
  await connection();
  const session = await getSessionContext();

  if (session.status === "unauthenticated") {
    const suffix =
      session.reason === "invalid_or_revoked_cookie" ? "&reason=expired" : "";
    redirect(`/login?returnUrl=%2Fdashboard${suffix}`);
  }

  if (session.status !== "authenticated") {
    redirect(`/account-status?status=${session.status}`);
  }

  const user = toUserProfileDto(session.user);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-10 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">
            Authenticated Member Shell
          </p>
          <h1 className="font-serif text-3xl font-semibold text-foreground">
            Welcome, {user.displayName}
          </h1>
          <p className="text-sm text-muted-foreground">{user.email}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard/settings">
              <Settings className="h-4 w-4" aria-hidden="true" />
              <span>Account Settings</span>
            </Link>
          </Button>
          {user.role === "admin" ? (
            <Button asChild variant="secondary" size="sm">
              <Link href="/admin">
                <Shield className="h-4 w-4" aria-hidden="true" />
                <span>Admin Console</span>
              </Link>
            </Button>
          ) : null}
        </div>
      </header>

      {!user.emailVerified ? (
        <section
          aria-label="Email verification required"
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-warning/40 bg-accent-soft p-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-foreground">
                Email verification required for sensitive matrimonial actions
              </p>
              <p className="text-muted-foreground">
                Creating biodatas, sending interests, unlocking contacts, and messaging remain
                locked until your email address is verified.
              </p>
            </div>
          </div>
          <Button asChild size="sm">
            <Link href="/verify-email">Verify Email</Link>
          </Button>
        </section>
      ) : (
        <section
          aria-label="Verified identity status"
          className="flex items-center gap-3 rounded-xl border border-success/30 bg-success/5 p-4 text-sm text-foreground"
        >
          <BadgeCheck className="h-5 w-5 shrink-0 text-success" aria-hidden="true" />
          <span>Your email address is verified and your server-backed session is active.</span>
        </section>
      )}

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <UserIcon className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>Authoritative Role</span>
          </div>
          <p className="font-serif text-xl font-semibold capitalize text-foreground">{user.role}</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <Shield className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            <span>Membership Tier</span>
          </div>
          <p className="font-serif text-xl font-semibold capitalize text-foreground">
            {user.membershipTier}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <Lock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>Account Status</span>
          </div>
          <p className="font-serif text-xl font-semibold capitalize text-foreground">
            {user.accountStatus}
          </p>
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="font-serif text-xl font-semibold text-foreground">Session Security</h2>
          <p className="text-sm text-muted-foreground">
            Your session is backed by an HttpOnly Firebase Admin session cookie verified against
            PostgreSQL on every protected request.
          </p>
        </div>
        <SessionActions />
      </section>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <main id="main-content" className="flex flex-1 flex-col bg-background">
      <Suspense
        fallback={
          <div className="flex flex-1 items-center justify-center py-24">
            <LoadingSpinner label="Verifying your session…" />
          </div>
        }
      >
        <DashboardContent />
      </Suspense>
    </main>
  );
}
