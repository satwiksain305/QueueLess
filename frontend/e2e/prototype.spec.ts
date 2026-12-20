import { expect, test } from "@playwright/test";

test("registration is clear and safely disabled until Supabase is configured", async ({ page }) => {
  await page.goto("/register");
  await expect(page.getByText(/authentication setup is missing/i)).toBeVisible();
  await expect(page.getByRole("button", { name: /create business account/i })).toBeDisabled();
});

test("customer can join sample queue and view the shared QueueCast state", async ({ page }) => {
  await page.goto("/q/coffee");
  await page.getByRole("button", { name: /get a ticket/i }).click();
  await expect(page).toHaveURL(/\/t\/coffee\/ticket-/);
  await expect(page.getByRole("heading", { name: "Q-005" })).toBeVisible();
  await page.goto("/cast/coffee");
  await expect(page.getByRole("heading", { name: "B-021" })).toBeVisible();
  await expect(page.getByText("Screen display · demo data")).toBeVisible();
});

test("protected business routes do not open without an authenticated Supabase session", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/app/queues/coffee");
  await expect(
    page.getByRole("heading", { name: /business accounts need supabase setup/i }),
  ).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    client: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.client + 1);
});
