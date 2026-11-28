"use client";

import { ErrorState } from "@/components/shared/error-state";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ reset }: GlobalErrorProps) {
  return (
    <main className="flex min-h-[70vh] items-center justify-center px-6 py-16">
      <ErrorState
        title="We encountered an unexpected issue"
        description="Please try refreshing this view. If the problem persists, contact our support team."
        onRetry={reset}
        className="w-full max-w-lg"
      />
    </main>
  );
}
