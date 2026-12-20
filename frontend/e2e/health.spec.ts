import { expect, test } from "@playwright/test";

test("the development page connects to FastAPI through Vite", async ({ page }) => {
  await page.goto("/dev/status");

  await expect(page.getByRole("heading", { name: "Development status" })).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Backend connected");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(253, 251, 247)");
});

test("a failed request can be retried", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("queueless-theme", "dark"));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.route("**/api/health", (route) => route.abort());
  await page.goto("/dev/status");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(21, 19, 17)");
  await expect(page.getByRole("status")).toContainText("Backend unavailable");

  await page.unroute("**/api/health");
  await page.getByRole("button", { name: "Check again" }).click();
  await expect(page.getByRole("status")).toHaveText("Backend connected");
});
