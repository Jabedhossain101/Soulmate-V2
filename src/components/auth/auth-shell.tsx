import type { ReactNode } from "react";
import Link from "next/link";
import { Heart, Lock, ShieldCheck, UserCheck } from "lucide-react";
import { siteConfig } from "@/config/site";

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthShell({ title, subtitle, children, footer }: AuthShellProps) {
  return (
    <div className="flex min-h-screen flex-1 flex-col bg-background lg:grid lg:grid-cols-12">
      {/* Left Brand Heritage Panel (Desktop) */}
      <aside className="hidden lg:col-span-5 lg:flex lg:flex-col lg:justify-between bg-[#881337] px-12 py-12 text-[#FAF8F5]">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B4833E] rounded-lg"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#B4833E]/40 bg-[#FAF8F5]/10 text-[#FAF8F5]">
              <Heart className="h-5 w-5 text-[#E3C088]" aria-hidden="true" />
            </span>
            <span className="font-serif text-2xl font-semibold tracking-tight">
              {siteConfig.name}
            </span>
          </Link>

          <div className="mt-16 max-w-md space-y-5">
            <div className="h-0.5 w-12 bg-[#B4833E]" aria-hidden="true" />
            <h2 className="font-serif text-3xl font-medium leading-snug text-[#FAF8F5]">
              Meaningful introductions built on dignity, privacy, and trust.
            </h2>
            <p className="text-sm leading-relaxed text-[#FAF8F5]/80">
              Every member account is protected by server-verified sessions, private contact
              segregation, and deliberate family-first privacy controls.
            </p>
          </div>
        </div>

        <ul className="space-y-4 border-t border-[#FAF8F5]/15 pt-8 text-sm text-[#FAF8F5]/85">
          <li className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#E3C088]" aria-hidden="true" />
            <span>Private contact details remain isolated until explicitly authorized.</span>
          </li>
          <li className="flex items-start gap-3">
            <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#E3C088]" aria-hidden="true" />
            <span>Verified member identities and strict role-based security controls.</span>
          </li>
          <li className="flex items-start gap-3">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#E3C088]" aria-hidden="true" />
            <span>HttpOnly server-verified sessions with instant multi-device sign-out.</span>
          </li>
        </ul>
      </aside>

      {/* Right Authentication Form Panel */}
      <main
        id="main-content"
        className="flex flex-1 flex-col justify-between px-4 py-8 sm:px-8 lg:col-span-7 lg:px-16 lg:py-12"
      >
        <div className="flex items-center justify-between lg:justify-end">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
          >
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Heart className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-serif text-xl font-semibold text-foreground">
              {siteConfig.name}
            </span>
          </Link>
          <Link
            href="/"
            className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Back to home
          </Link>
        </div>

        <div className="mx-auto my-8 w-full max-w-md">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-xs sm:p-8">
            <header className="mb-6 space-y-2">
              <h1 className="font-serif text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                {title}
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
            </header>

            {children}
          </div>

          {footer ? (
            <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div>
          ) : null}
        </div>

        <p className="text-center text-xs text-muted-foreground lg:text-right">
          Protected by Firebase Authentication &amp; server-verified PostgreSQL sessions.
        </p>
      </main>
    </div>
  );
}
