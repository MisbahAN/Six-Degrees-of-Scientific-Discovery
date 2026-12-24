import { expect, test } from "@playwright/test";

test("a shared link traces the path with the real relations", async ({ page }) => {
  await page.goto("/?from=Q937&to=Q7251");
  const chain = page.getByRole("list").filter({ hasText: "David Hume" });
  await expect(chain).toContainText("Albert Einstein", { timeout: 15_000 });
  await expect(chain).toContainText("influenced by");
  await expect(chain).toContainText("Alan Turing");
  await expect(page.getByRole("status")).toContainText("3 hops");
});

test("search by typing, then trace", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "From" }).fill("Einst");
  await page.getByRole("option", { name: /Albert Einstein/ }).click();
  await page.getByRole("combobox", { name: "To" }).fill("Turi");
  await expect(page.getByRole("option", { name: /Alan Turing/ })).toBeVisible();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Trace the path" }).click();
  await expect(page.getByRole("status")).toContainText("3 hops", { timeout: 15_000 });
  await expect(page).toHaveURL(/from=Q937&to=Q7251/);
});

test("clicking a stop opens its details with a source link", async ({ page }) => {
  await page.goto("/?from=Q937&to=Q7251");
  await page.getByRole("button", { name: /David Hume/ }).click({ timeout: 15_000 });
  await expect(page.getByRole("complementary", { name: "About David Hume" })).toContainText("Wikidata Q1");
});

test("unconnected ideas say so", async ({ page }) => {
  await page.goto("/?from=Q3&to=Q937");
  await expect(page.getByRole("status")).toContainText("No chain connects", { timeout: 15_000 });
});

test("how it works demo plays to the meeting point", async ({ page }) => {
  await page.goto("/#how-it-works");
  const step = page.getByRole("button", { name: "Step" });
  while (await step.isEnabled()) await step.click();
  await expect(page.getByText(/The two sides touch/)).toBeVisible();
});
