import { expect, test } from "@playwright/test";

test("health endpoint returns 200 with safe status payload", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);

  const body = await response.json();
  expect(body.success).toBe(true);
  expect(body.data.status).toBe("ok");
  expect(body.data.liveness).toBe("ok");
  expect(body.data.service).toBe("soulmate-v2");
  expect(body.data.database).toEqual({
    configured: false,
    status: "not_configured",
  });
  expect(typeof body.requestId).toBe("string");
});

test("home foundation page renders cleanly", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Soulmate" })).toBeVisible();
});
