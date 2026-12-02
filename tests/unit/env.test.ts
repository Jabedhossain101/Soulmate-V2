import { describe, expect, it, vi } from "vitest";
import { parsePublicEnv } from "@/config/env";

vi.mock("server-only", () => ({}));

import { parseServerEnv } from "@/config/env.server";

describe("Environment configuration validation", () => {
  it("applies safe defaults for public env when optional vars are omitted", () => {
    const parsed = parsePublicEnv({});
    expect(parsed.NEXT_PUBLIC_APP_URL).toBe("http://localhost:3000");
    expect(parsed.NEXT_PUBLIC_FIREBASE_API_KEY).toBeUndefined();
  });

  it("rejects malformed NEXT_PUBLIC_APP_URL", () => {
    expect(() =>
      parsePublicEnv({
        NEXT_PUBLIC_APP_URL: "not-a-valid-url",
      })
    ).toThrow("Invalid public environment configuration");
  });

  it("parses valid PostgreSQL server env without requiring future-phase integrations", () => {
    const parsed = parseServerEnv({
      NODE_ENV: "development",
      LOG_LEVEL: "info",
      DATABASE_ENV: "development",
      DATABASE_URL: "postgresql://user:pass@ep-example-pooler.aws.neon.tech/soulmate_v2_dev?sslmode=require",
      DATABASE_URL_UNPOOLED:
        "postgresql://user:pass@ep-example.aws.neon.tech/soulmate_v2_dev?sslmode=require",
    });

    expect(parsed.NODE_ENV).toBe("development");
    expect(parsed.DATABASE_ENV).toBe("development");
    expect(parsed.DATABASE_URL).toContain("postgresql://");
    expect(parsed.STRIPE_SECRET_KEY).toBeUndefined();
  });

  it("rejects invalid PostgreSQL URL protocol", () => {
    expect(() =>
      parseServerEnv({
        DATABASE_URL: "https://invalid-protocol.example.com/db",
      })
    ).toThrow("Invalid server environment configuration");
  });
});
