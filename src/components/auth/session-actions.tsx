"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { logoutEveryDevice, logoutSingleDevice } from "@/features/auth/auth-client";

interface SessionActionsProps {
  showLogoutAll?: boolean;
}

export function SessionActions({ showLogoutAll = true }: SessionActionsProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [busyAction, setBusyAction] = useState<"single" | "all" | null>(null);

  async function handleLogout() {
    setBusyAction("single");
    try {
      await logoutSingleDevice();
      queryClient.clear();
      toast.success("You have been signed out.");
      router.replace("/login");
      router.refresh();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Could not complete sign-out.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleLogoutAll() {
    setBusyAction("all");
    try {
      await logoutEveryDevice();
      queryClient.clear();
      toast.success("All active sessions across your devices have been revoked.");
      router.replace("/login");
      router.refresh();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Could not revoke active sessions.");
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        type="button"
        variant="outline"
        onClick={handleLogout}
        disabled={busyAction !== null}
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        <span>{busyAction === "single" ? "Signing out…" : "Sign Out"}</span>
      </Button>
      {showLogoutAll ? (
        <Button
          type="button"
          variant="destructive"
          onClick={handleLogoutAll}
          disabled={busyAction !== null}
        >
          <ShieldOff className="h-4 w-4" aria-hidden="true" />
          <span>{busyAction === "all" ? "Revoking sessions…" : "Sign Out All Devices"}</span>
        </Button>
      ) : null}
    </div>
  );
}
