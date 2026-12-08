/**
 * Happy path: the Marketing owner ticks every checklist item, approves, and SEO opens.
 * Needs a seeded + imported database (npm run setup) and changes one page's state.
 */
import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

/** Marketing owner: E2E_EMAIL, else the "mkt" owner from prisma/staff.local.json (or the example file). */
function marketingOwnerEmail(): string {
  if (process.env.E2E_EMAIL) return process.env.E2E_EMAIL;
  const file = existsSync("prisma/staff.local.json") ? "prisma/staff.local.json" : "prisma/staff.example.json";
  return JSON.parse(readFileSync(file, "utf8")).owners.mkt.email;
}

const EMAIL = marketingOwnerEmail();
const PASSWORD = process.env.E2E_PASSWORD ?? process.env.SEED_DEFAULT_PASSWORD ?? "";

test("check all items → approve → next stage opens", async ({ page }) => {
  await page.goto("/login");
  test.skip(!PASSWORD, "Set E2E_PASSWORD or SEED_DEFAULT_PASSWORD");
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Go-live dashboard" })).toBeVisible();

  // A page that has not started yet, waiting at Marketing
  await page.goto("/pages?stage=mkt&status=NOT_STARTED");
  const firstPage = page.locator("tbody a[href^='/pages/']").first();
  const title = (await firstPage.textContent())!.replace("↳", "").trim();
  await firstPage.click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(title);

  const marketing = page.locator("[data-slot=card]").filter({ has: page.getByRole("button", { name: /^Marketing/ }) });
  const approve = marketing.getByRole("button", { name: "Approve" });
  await expect(approve).toBeDisabled();

  const boxes = marketing.getByRole("checkbox");
  const count = await boxes.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    await boxes.nth(i).check();
    await expect(boxes.nth(i)).toBeChecked();
    await expect(marketing.getByText(`${i + 1}/${count}`)).toBeVisible();
  }

  await expect(approve).toBeEnabled();
  await approve.click();

  await expect(marketing.getByText("Approved", { exact: true })).toBeVisible();
  const seo = page.locator("[data-slot=card]").filter({ has: page.getByRole("button", { name: /^SEO/ }) });
  await expect(seo.getByText("Pending", { exact: true })).toBeVisible();
  await expect(page.getByText("In progress", { exact: true }).first()).toBeVisible();
});
