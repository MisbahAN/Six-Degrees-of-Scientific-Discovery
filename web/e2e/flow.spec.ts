import { expect, test } from "@playwright/test";

// The tests run against a real Go server loaded with a tiny fixture graph.
const path = (page: import("@playwright/test").Page) => page.getByRole("list", { name: "The path" });

test("the first screen already shows a real path", async ({ page }) => {
  await page.goto("/");
  await expect(path(page)).toContainText("David Hume");
  await expect(page.getByRole("status")).toContainText("3 hops");
});

test("a shared link searches live and shows the real relations", async ({ page }) => {
  await page.goto("/?from=Q1&to=Q7251");
  await expect(path(page)).toContainText("Saul Kripke", { timeout: 15_000 });
  await expect(path(page)).toContainText("influenced");
  await expect(page.getByRole("status")).toContainText("2 hops");
});

test("search by typing, then trace", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "From" }).fill("Saul");
  await page.getByRole("option", { name: /Saul Kripke/ }).click();
  await page.getByRole("combobox", { name: "To" }).fill("Alan");
  await page.getByRole("option", { name: /Alan Turing/ }).click();
  await page.getByRole("button", { name: "Trace" }).click();
  await expect(page).toHaveURL(/from=Q2&to=Q7251/);
  await expect(page.getByRole("status")).toContainText("1 hop", { timeout: 15_000 });
});

test("clicking a step opens its details with a source link", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /David Hume/ }).click();
  await expect(page.getByRole("complementary", { name: "About David Hume" })).toContainText("Wikidata Q37160");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("complementary")).toHaveCount(0);
});

test("unconnected ideas say so", async ({ page }) => {
  await page.goto("/?from=Q3&to=Q937");
  await expect(page.getByRole("status")).toContainText("No chain connects", { timeout: 15_000 });
});

test("double clicking Trace runs one search and ends on the answer", async ({ page }) => {
  await page.goto("/?from=Q937&to=Q7251");
  await page.getByRole("button", { name: "Trace" }).dblclick();
  await expect(page.getByRole("status")).toContainText("3 hops");
});

test("back and forward restore the earlier pair", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Curie to Darwin" }).click();
  await expect(page.getByRole("status")).toContainText("4 hops");
  await page.goBack();
  await expect(page.getByRole("status")).toContainText("3 hops");
  await page.goForward();
  await expect(page.getByRole("status")).toContainText("4 hops");
});

test("explore opens a full-screen view and Escape closes it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Explore around this path" }).click();
  await expect(page.getByRole("dialog", { name: "Explore around this path" })).toBeVisible();
  // focus moves in the same effect that listens for Escape, so wait for it before pressing
  await expect(page.getByRole("button", { name: "Close" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("how it works has its own address and the demo plays to the meeting point", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "How it works" }).first().click();
  await expect(page).toHaveURL(/\/how-it-works$/);
  const step = page.getByRole("button", { name: "Step" });
  while (await step.isVisible()) await step.click();
  await expect(page.getByText(/The two sides touch/)).toBeVisible();
});
