import { expect, test } from "@playwright/test";

test("the desktop landing page presents all five features and links to the full demo", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Less waiting.More living.");
  for (const feature of ["Smart Arrival", "Zero Install", "Queue Pulse", "FlexTurn", "QueueCast"]) {
    await expect(page.getByRole("heading", { name: feature, exact: true })).toBeVisible();
  }
  await page.getByRole("link", { name: "Try the interactive demo" }).click();
  await expect(page).toHaveURL(/\/demo$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Take a turn.");
  expect(errors).toEqual([]);
});

test("the two demo views share a turn and make no backend requests", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/")) requests.push(request.url());
  });
  await page.goto("/demo");
  const demo = page.getByRole("region", { name: "Interactive queue demo" });
  await demo.getByRole("button", { name: "Join queue" }).click();
  await expect(demo.getByText("3 people ahead of you", { exact: true })).toBeVisible();
  await expect(demo.getByText("About 12 min", { exact: true })).toBeVisible();
  await demo.getByRole("button", { name: "Business" }).click();
  await expect(demo.getByRole("list", { name: "Waiting tokens" })).toContainText("B-024");
  await demo.getByLabel("Demo queue name").fill("Coffee counter");
  await demo.getByRole("button", { name: "Save" }).click();
  await expect(demo.locator(".demo-name")).toHaveText("Coffee counter");
  for (let index = 0; index < 5; index += 1) {
    await demo.getByRole("button", { name: "Advance queue" }).click();
  }
  await demo.getByRole("button", { name: "Customer" }).click();
  await expect(demo.getByRole("alert")).toContainText("It’s your turn");
  await demo.getByRole("button", { name: "Advance queue" }).click();
  await demo.getByRole("button", { name: "Advance queue" }).click();
  await expect(demo.getByText("Visit complete", { exact: true })).toBeVisible();

  await demo.getByRole("button", { name: "Reset", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Reset the demo queue?" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(demo.getByRole("button", { name: "Reset", exact: true })).toBeFocused();
  await demo.getByRole("button", { name: "Reset", exact: true }).click();
  await dialog.getByRole("button", { name: "Reset queue" }).click();
  await expect(demo.getByRole("button", { name: "Join queue" })).toBeVisible();
  await demo.getByRole("button", { name: "Join queue" }).click();
  await page.reload();
  await expect(demo.getByRole("button", { name: "Join queue" })).toBeVisible();
  expect(requests).toEqual([]);
});

test("mobile navigation and FAQ work by keyboard and the page reflows at 320 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  const menu = page.getByRole("button", { name: "Open menu" });
  await menu.focus();
  await page.keyboard.press("Enter");
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "FAQ" })
    .press("Enter");
  await expect(page).toHaveURL(/#faq$/);
  await expect(page.getByRole("region", { name: "Good to know." })).toBeFocused();
  const question = page
    .locator("summary")
    .filter({ hasText: "Do customers need an app or account?" });
  await page.keyboard.press("Tab");
  await expect(question).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText(/They can scan a QR code/)).toBeVisible();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
});

test("landing content fits phones and uses the available desktop width", async ({ page }) => {
  await page.goto("/");
  await page.locator(".hero").waitFor();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 768, 821, 1024, 1366, 1920]) {
    await page.setViewportSize({ width, height: 840 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    const hero = await page.locator(".hero").boundingBox();
    expect(hero!.width).toBeGreaterThanOrEqual(Math.min(width - 64, 1440));
  }
});

test("the horizontal switch defaults to light and saves explicit choices", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const body = page.locator("body");
  const control = page.getByRole("switch", { name: "Dark mode" });
  const thumb = control.locator(".theme-thumb");
  await expect(control).not.toBeChecked();
  await expect(body).toHaveCSS("background-color", "rgb(253, 251, 247)");
  await control.press("ArrowRight");
  await expect(control).toBeChecked();
  await expect(body).toHaveCSS("background-color", "rgb(21, 19, 17)");
  await expect(thumb).toHaveCSS("transform", "matrix(1, 0, 0, 1, 36, 0)");
  await page.reload();
  await expect(control).toBeChecked();
  await control.press("ArrowLeft");
  await expect(control).not.toBeChecked();
  await expect(body).toHaveCSS("background-color", "rgb(253, 251, 247)");
  await control.click();
  await expect(control).toBeChecked();
  await expect(body).toHaveCSS("background-color", "rgb(21, 19, 17)");
});
