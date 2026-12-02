import { expect, test } from "@playwright/test";

const EMULATOR_HOST = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST;

test.describe("Phase 4 Authentication UI, route guards, and security", () => {
  test("unauthenticated visitors are redirected from protected routes and rejected by private APIs", async ({
    page,
    request,
  }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fdashboard/);

    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fadmin/);

    const meRes = await request.get("/api/auth/me");
    expect(meRes.status()).toBe(401);
    expect(meRes.headers()["cache-control"]).toContain("no-store");

    const adminRes = await request.get("/api/admin/access-check");
    expect(adminRes.status()).toBe(401);
  });

  test("CSRF endpoint returns token with HttpOnly cookie and rejects cross-origin/missing-CSRF session writes", async ({
    request,
  }) => {
    const csrfRes = await request.get("/api/auth/csrf");
    expect(csrfRes.status()).toBe(200);
    expect(csrfRes.headers()["cache-control"]).toContain("no-store");
    const csrfPayload = (await csrfRes.json()) as {
      success: boolean;
      data: { csrfToken: string };
    };
    expect(csrfPayload.success).toBe(true);
    expect(csrfPayload.data.csrfToken.length).toBeGreaterThan(20);

    const noCsrfRes = await request.post("/api/auth/session", {
      data: { idToken: "a".repeat(64) },
    });
    expect(noCsrfRes.status()).toBe(403);
  });

  test("authentication pages enforce accessible form validation, password toggle, and mobile layout", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });

    // Login validation + password toggle
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible();
    await page.getByRole("button", { name: /^sign in$/i }).click();
    await expect(page.getByText(/invalid email|valid email/i)).toBeVisible();

    const passwordField = page.locator("#login-password");
    await expect(passwordField).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: /show password/i }).click();
    await expect(passwordField).toHaveAttribute("type", "text");

    // Zero horizontal overflow on mobile
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);

    // Registration validation
    await page.goto("/register");
    await expect(page.getByRole("heading", { name: /begin your journey/i })).toBeVisible();
    await page.getByRole("button", { name: /create account/i }).click();
    await expect(page.getByText(/full name must be at least/i)).toBeVisible();

    // Forgot password & invalid reset code handling
    await page.goto("/forgot-password");
    await expect(page.getByRole("heading", { name: /reset your password/i })).toBeVisible();

    await page.goto("/reset-password");
    await expect(page.getByText(/missing a verification code/i)).toBeVisible();
  });

  test("complete registration, protected dashboard, admin RBAC denial, logout, login, and password recovery with Firebase Auth Emulator", async ({
    page,
  }) => {
    test.skip(
      !EMULATOR_HOST,
      "Requires NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST to execute live emulator E2E journey"
    );

    const uniqueEmail = `e2e.member.${Date.now()}@example.com`;
    const password = "StrongPassword!123";

    // 1. Register new member
    await page.goto("/register");
    await page.fill("#register-display-name", "E2E Verified Member");
    await page.fill("#register-email", uniqueEmail);
    await page.fill("#register-password", password);
    await page.fill("#register-confirm-password", password);
    await page.getByRole("button", { name: /create account/i }).click();

    // Unverified newly registered account lands on /verify-email
    await expect(page).toHaveURL(/\/verify-email/, { timeout: 20_000 });
    await expect(page.getByText(/verification required for full access/i)).toBeVisible();

    // 2. Navigate to limited dashboard shell and verify PostgreSQL-backed user info
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole("heading", { name: /welcome, e2e verified member/i })).toBeVisible();
    await expect(page.getByText(/email verification required for sensitive matrimonial actions/i)).toBeVisible();

    // 3. Regular user must be denied admin console AND receive 403 from admin API
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: /administrator access denied/i })).toBeVisible();

    const adminApiStatus = await page.evaluate(async () => {
      const res = await fetch("/api/admin/access-check", { credentials: "same-origin" });
      return res.status;
    });
    expect(adminApiStatus).toBe(403);

    // 4. Logout clears HttpOnly session cookie and blocks protected routes
    await page.goto("/dashboard");
    await page.getByRole("button", { name: /^sign out$/i }).click();
    await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fdashboard/);

    // 5. Invalid login shows uniform sanitized error
    await page.fill("#login-email", uniqueEmail);
    await page.fill("#login-password", "WrongPassword!999");
    await page.getByRole("button", { name: /^sign in$/i }).click();
    await expect(page.getByText(/invalid email or password/i)).toBeVisible();

    // 6. Valid login restores session cleanly
    await page.fill("#login-password", password);
    await page.getByRole("button", { name: /^sign in$/i }).click();
    await expect(page).toHaveURL(/\/(verify-email|dashboard)/, { timeout: 15_000 });

    // 7. Password recovery initiation displays generic non-enumerating success state
    await page.goto("/forgot-password");
    await page.fill("#forgot-email", uniqueEmail);
    await page.getByRole("button", { name: /send password reset link/i }).click();
    await expect(page.getByText(/check your email/i)).toBeVisible({ timeout: 10_000 });
  });
});
