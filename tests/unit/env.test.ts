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

  it("parses valid server env without requiring future-phase integrations", () => {
    const parsed = parseServerEnv({
      NODE_ENV: "development",
      LOG_LEVEL: "info",
      MONGODB_URI: "mongodb+srv://user:pass@cluster.mongodb.net/soulmate_v2_dev",
    });

    expect(parsed.NODE_ENV).toBe("development");
    expect(parsed.MONGODB_URI).toContain("mongodb+srv://");
    expect(parsed.STRIPE_SECRET_KEY).toBeUndefined();
  });

  it("rejects invalid MONGODB_URI protocol", () => {
    expect(() =>
      parseServerEnv({
        MONGODB_URI: "https://invalid-protocol.example.com",
      })
    ).toThrow("Invalid server environment configuration");
  });
});
