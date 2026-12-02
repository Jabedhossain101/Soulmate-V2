import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { SessionActions } from "@/components/auth/session-actions";
import { LoadingSpinner } from "@/components/shared/loading-spinner";
import { Button } from "@/components/ui/button";
import { roleHasPermission } from "@/server/auth/rbac";
import { getSessionContext, toUserProfileDto } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Admin Console",
  description: "Protected administrative access boundary.",
};

async function AdminContent() {
  await connection();
  const session = await getSessionContext();

  if (session.status === "unauthenticated") {
    const suffix =
      session.reason === "invalid_or_revoked_cookie" ? "&reason=expired" : "";
    redirect(`/login?returnUrl=%2Fadmin${suffix}`);
  }

  if (session.status !== "authenticated") {
    redirect(`/account-status?status=${session.status}`);
  }

  const user = toUserProfileDto(session.user);

  if (!roleHasPermission(user.role, "admin:access_dashboard")) {
    return (
      <div className="mx-auto flex max-w-lg flex-1 flex-col items-center justify-center px-6 py-20 text-center">
        <div className="w-full rounded-2xl border border-destructive/30 bg-card p-8 space-y-5 shadow-xs">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="font-serif text-2xl font-semibold text-foreground">
              Administrator Access Denied
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Your account does not hold administrative privileges. Access to the admin console is
              enforced strictly by server-side PostgreSQL RBAC.
            </p>
          </div>
          <Button asChild className="w-full">
            <Link href="/dashboard">Return to Member Dashboard</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-10 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
            <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>Administrative Access Verified</span>
          </div>
          <h1 className="font-serif text-3xl font-semibold text-foreground">
            Soulmate Admin Shell
          </h1>
          <p className="text-sm text-muted-foreground">
            Signed in as administrator {user.displayName} ({user.email}).
          </p>
        </div>

        <Button asChild variant="outline" size="sm">
          <Link href="/dashboard">Member Dashboard</Link>
        </Button>
      </header>

      <section className="rounded-xl border border-border bg-card p-6 space-y-3">
        <h2 className="font-serif text-xl font-semibold text-foreground">RBAC Boundary Active</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Administrative authorization is verified on every request against PostgreSQL{" "}
          <code className="rounded bg-secondary px-1.5 py-0.5 text-xs">users.role</code>. Full
          moderation queues, analytics, and audit log tables will be delivered in Phase 10.
        </p>
        <div className="pt-2">
          <SessionActions />
        </div>
      </section>
    </div>
  );
}

export default function AdminPage() {
  return (
    <main id="main-content" className="flex flex-1 flex-col bg-background">
      <Suspense
        fallback={
          <div className="flex flex-1 items-center justify-center py-24">
            <LoadingSpinner label="Verifying administrative privileges…" />
          </div>
        }
      >
        <AdminContent />
      </Suspense>
    </main>
  );
}
