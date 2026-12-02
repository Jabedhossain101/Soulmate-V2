import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import type { NextRequest } from "next/server";
import { getServerEnv } from "@/config/env.server";
import { RateLimitError } from "@/lib/security/errors";
import { logger } from "@/lib/security/logger";

export type RateLimitBucket = "auth:session" | "auth:csrf" | "auth:logout" | "auth:logout-all";

interface BucketPolicy {
  limit: number;
  windowSeconds: number;
  windowLabel: `${number} s` | `${number} m`;
}

const BUCKET_POLICIES: Record<RateLimitBucket, BucketPolicy> = {
  "auth:session": { limit: 10, windowSeconds: 60, windowLabel: "60 s" },
  "auth:csrf": { limit: 30, windowSeconds: 60, windowLabel: "60 s" },
  "auth:logout": { limit: 20, windowSeconds: 60, windowLabel: "60 s" },
  "auth:logout-all": { limit: 5, windowSeconds: 300, windowLabel: "5 m" },
};

export interface RateLimitResult {
  allowed: boolean;
  mode: "upstash_redis" | "emergency_fallback" | "unconfigured_dev_bypass";
  limit: number;
  remaining: number;
  resetAtMs: number;
}

interface EmergencyEntry {
  count: number;
  resetAtMs: number;
}

const globalRateLimitState = globalThis as unknown as {
  __soulmateRedis?: Redis | null;
  __soulmateLimiters?: Map<RateLimitBucket, Ratelimit>;
  __soulmateEmergencyStore?: Map<string, EmergencyEntry>;
  __soulmateWarnedMissingRedis?: boolean;
};

function getUpstashLimiter(bucket: RateLimitBucket): Ratelimit | null {
  const env = getServerEnv();
  if (!env.UPSTASH_REDIS_REST_URL || !env.UPSTASH_REDIS_REST_TOKEN) {
    return null;
  }

  if (!globalRateLimitState.__soulmateRedis) {
    globalRateLimitState.__soulmateRedis = new Redis({
      url: env.UPSTASH_REDIS_REST_URL,
      token: env.UPSTASH_REDIS_REST_TOKEN,
    });
  }

  if (!globalRateLimitState.__soulmateLimiters) {
    globalRateLimitState.__soulmateLimiters = new Map();
  }

  const existing = globalRateLimitState.__soulmateLimiters.get(bucket);
  if (existing) {
    return existing;
  }

  const policy = BUCKET_POLICIES[bucket];
  const limiter = new Ratelimit({
    redis: globalRateLimitState.__soulmateRedis,
    limiter: Ratelimit.slidingWindow(policy.limit, policy.windowLabel),
    prefix: `soulmate:rl:${bucket}`,
    analytics: false,
  });

  globalRateLimitState.__soulmateLimiters.set(bucket, limiter);
  return limiter;
}

/**
 * Extracts a normalized client identifier from reverse-proxy headers.
 */
export function getClientIp(request: NextRequest): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstHop = forwardedFor.split(",")[0]?.trim();
    if (firstHop) {
      return firstHop;
    }
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp;
  }

  return "unknown";
}

function checkEmergencyLocalThrottle(
  bucket: RateLimitBucket,
  identifier: string,
  nowMs = Date.now()
): RateLimitResult {
  const policy = BUCKET_POLICIES[bucket];
  if (!globalRateLimitState.__soulmateEmergencyStore) {
    globalRateLimitState.__soulmateEmergencyStore = new Map();
  }

  const store = globalRateLimitState.__soulmateEmergencyStore;
  const key = `${bucket}:${identifier}`;
  const current = store.get(key);

  if (!current || current.resetAtMs <= nowMs) {
    const resetAtMs = nowMs + policy.windowSeconds * 1000;
    store.set(key, { count: 1, resetAtMs });
    return {
      allowed: true,
      mode: "emergency_fallback",
      limit: policy.limit,
      remaining: Math.max(0, policy.limit - 1),
      resetAtMs,
    };
  }

  current.count += 1;
  const allowed = current.count <= policy.limit;
  return {
    allowed,
    mode: "emergency_fallback",
    limit: policy.limit,
    remaining: Math.max(0, policy.limit - current.count),
    resetAtMs: current.resetAtMs,
  };
}

/**
 * Checks distributed Upstash Redis rate limiting for auth endpoints.
 * Falls back safely in local dev/test when Redis is not configured, and uses
 * a conservative process-local emergency throttle (with loud warning) if
 * Upstash Redis is unexpectedly unavailable in production.
 */
export async function checkRateLimit(
  bucket: RateLimitBucket,
  identifier: string,
  options: { forceEmergencyThrottle?: boolean } = {}
): Promise<RateLimitResult> {
  const policy = BUCKET_POLICIES[bucket];
  const limiter = getUpstashLimiter(bucket);

  if (limiter && !options.forceEmergencyThrottle) {
    try {
      const result = await limiter.limit(identifier);
      return {
        allowed: result.success,
        mode: "upstash_redis",
        limit: result.limit,
        remaining: result.remaining,
        resetAtMs: result.reset,
      };
    } catch (error: unknown) {
      logger.error("Upstash Redis rate limit call failed; applying emergency fallback", {
        bucket,
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      return checkEmergencyLocalThrottle(bucket, identifier);
    }
  }

  const env = getServerEnv();
  if (env.NODE_ENV === "production" || options.forceEmergencyThrottle) {
    if (!globalRateLimitState.__soulmateWarnedMissingRedis && !options.forceEmergencyThrottle) {
      globalRateLimitState.__soulmateWarnedMissingRedis = true;
      logger.warn(
        "UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN not configured in production; using non-distributed emergency throttle"
      );
    }
    return checkEmergencyLocalThrottle(bucket, identifier);
  }

  return {
    allowed: true,
    mode: "unconfigured_dev_bypass",
    limit: policy.limit,
    remaining: policy.limit,
    resetAtMs: Date.now() + policy.windowSeconds * 1000,
  };
}

export async function enforceRateLimit(
  request: NextRequest,
  bucket: RateLimitBucket,
  customKey?: string
): Promise<RateLimitResult> {
  const identifier = customKey ?? getClientIp(request);
  const result = await checkRateLimit(bucket, identifier);
  if (!result.allowed) {
    throw new RateLimitError("Too many authentication requests. Please wait a moment and try again.");
  }
  return result;
}

export function resetEmergencyRateLimitStoreForTests(): void {
  globalRateLimitState.__soulmateEmergencyStore?.clear();
  globalRateLimitState.__soulmateWarnedMissingRedis = false;
}
