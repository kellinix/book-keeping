import { test, expect } from "@playwright/test";
test("homepage has honest UK positioning and no active MTD checkout", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Making Tax Digital, Made Simple." })
  ).toBeVisible();
  await expect(
    page.getByText("HMRC filing integration: In Development.", { exact: false })
  ).toBeVisible();
  await expect(page.getByText(/340\+|4.8 \/ 5|Thousands of/)).toHaveCount(0);
});
test("register and login remain available", async ({ page }) => {
  await page.goto("/auth/register");
  await expect(
    page.getByRole("heading", { name: "Create an account" })
  ).toBeVisible();
  await page.goto("/auth/login");
  await expect(
    page.getByRole("heading", { name: "Welcome back" })
  ).toBeVisible();
});
test("mobile layout and isolated example approval", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: "Start Free", exact: true }).first()
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true);
  await page.screenshot({
    path: "test-results/voiceledger-mobile.png",
    fullPage: true,
  });
  await page.goto("/demo");
  await expect(page.getByText(/illustrative data only/)).toBeVisible();
  await page.getByRole("button", { name: "Approve example draft" }).click();
  await expect(page.getByText("Petrol - example approved draft")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Example approved" })
  ).toBeDisabled();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Approve example draft" })
  ).toBeEnabled();
});
test("tax screening uses prior return gross income and supported work types", async ({
  page,
}) => {
  await page.goto("/tax");
  await page.getByLabel("Gross qualifying income - source 1").fill("50000");
  await expect(page.getByRole("status")).toContainText("Not above");
  await page.getByLabel("Gross qualifying income - source 1").fill("50000.01");
  await expect(page.getByRole("status")).toContainText(
    "Above this rollout threshold"
  );
  await expect(page.getByRole("combobox", { name: "Work type", exact: true }).locator('option[value="limited_company"]')).toHaveCount(0);
});
