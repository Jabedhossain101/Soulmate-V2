"use client";

import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AUTH_BROADCAST_CHANNEL,
  fetchCurrentUser,
  type AuthBroadcastEvent,
} from "@/features/auth/auth-client";
import type { UserProfileDto } from "@/types/database-contracts";

export const AUTH_ME_QUERY_KEY = ["auth", "me"] as const;

export function useAuthSyncChannel(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
      return;
    }

    const channel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
    channel.onmessage = (event: MessageEvent<AuthBroadcastEvent>) => {
      if (event.data?.type === "LOGOUT") {
        queryClient.clear();
      } else if (event.data?.type === "SESSION_UPDATED") {
        void queryClient.invalidateQueries({ queryKey: AUTH_ME_QUERY_KEY });
      }
    };

    return () => {
      channel.close();
    };
  }, [queryClient]);
}

export function useCurrentUser(options: { enabled?: boolean } = {}) {
  return useQuery<UserProfileDto | null>({
    queryKey: AUTH_ME_QUERY_KEY,
    queryFn: fetchCurrentUser,
    enabled: options.enabled ?? true,
    retry: false,
    staleTime: 30_000,
    gcTime: 60_000,
  });
}
