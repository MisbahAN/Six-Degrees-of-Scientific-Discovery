import { expect, test } from "@playwright/test";

// The tests run against a real Go server loaded with a tiny fixture graph. The stored names are the real
// graph's, with ids this fixture does not have, so these tests leave them out and use the server's suggestions.
test.beforeEach(({ page }) => page.route("**/names.json", (route) => route.abort()));

const tile = (page: import("@playwright/test").Page, name: RegExp) => page.getByRole("button", { name });

test("the first screen already shows a real path", async ({ page }) => {
  await page.goto("/");
  await expect(tile(page, /Alexander von Humboldt/)).toBeVisible();
  await expect(page.getByRole("status")).toContainText("4 hops");
});

test("a shared link searches live and shows the real relations", async ({ page }) => {
  await page.goto("/?from=Q1&to=Q7251");
  await expect(tile(page, /Saul Kripke/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("influenced", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("status")).toContainText("2 hops");
});

test("search by typing, then run BFS", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "From" }).fill("Saul");
  await page.getByRole("option", { name: /Saul Kripke/ }).click();
  await page.getByRole("combobox", { name: "To" }).fill("Alan");
  await page.getByRole("option", { name: /Alan Turing/ }).click();
  await page.getByRole("button", { name: "Run BFS" }).click();
  await expect(page).toHaveURL(/from=Q2&to=Q7251/);
  await expect(page.getByRole("status")).toContainText("1 hop", { timeout: 15_000 });
});

test("clicking a step opens its details with a source link", async ({ page }) => {
  await page.goto("/?from=Q937&to=Q7251");
  await tile(page, /David Hume/).click();
  await expect(page.getByRole("complementary", { name: "About David Hume" })).toContainText("Wikidata Q37160");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("complementary")).toHaveCount(0);
});

test("a content blocker that drops health checks does not stop a search", async ({ page }) => {
  // The fixture has no Isaac Newton or penicillin, so this uses its Einstein to Turing path.
  const urls: string[] = [];
  page.on("request", (req) => urls.push(req.url()));
  await page.route("**/healthz", (route) => route.abort());
  await page.goto("/?from=Q937&to=Q7251");
  await expect(page.getByRole("status")).toContainText("3 hops", { timeout: 15_000 });
  const path = (url: string) => new URL(url).pathname;
  expect(urls.map(path).filter((p) => /health|ads|track|analytics/i.test(p))).toEqual([]);
});

test("unconnected ideas say so", async ({ page }) => {
  await page.goto("/?from=Q3&to=Q937");
  await expect(page.getByRole("status")).toContainText("No chain connects", { timeout: 15_000 });
});

test("double clicking Run BFS runs one search and ends on the answer", async ({ page }) => {
  await page.goto("/?from=Q937&to=Q7251");
  await page.getByRole("button", { name: "Run BFS" }).dblclick();
  await expect(page.getByRole("status")).toContainText("3 hops");
});

test("back and forward restore the earlier pair", async ({ page }) => {
  await page.goto("/?from=Q937&to=Q7251");
  await page.getByRole("button", { name: "Curie to Darwin" }).click();
  await expect(page.getByRole("status")).toContainText("4 hops");
  await page.goBack();
  await expect(page.getByRole("status")).toContainText("3 hops");
  await page.goForward();
  await expect(page.getByRole("status")).toContainText("4 hops");
});

test.describe("with motion", () => {
  test.use({ reducedMotion: "no-preference" });

  test("Escape skips to the answer and Watch again plays it once more", async ({ page }) => {
    await page.goto("/");
    const again = page.getByRole("button", { name: "Watch again" });
    await expect(page.getByText(/ideas searched/)).toBeVisible(); // the picture is playing
    await expect(again).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(again).toBeVisible();
    await again.click();
    await expect(again).toBeHidden();
  });

  test("a new search replaces the one still playing", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Einstein to Turing" }).click();
    await page.getByRole("button", { name: "Curie to Darwin" }).click();
    await expect(page).toHaveURL(/from=Q7186&to=Q1035/);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("status")).toContainText("4 hops");
    await expect(tile(page, /Alexander von Humboldt/)).toBeVisible();
    await expect(tile(page, /David Hume/)).toHaveCount(0);
  });
});

test("how a search runs goes one round at a time", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "First round" }).click();
  await expect(page.getByText(/^Round 1:/)).toBeVisible();
  await page.getByRole("button", { name: "Next round" }).click();
  await expect(page.getByText(/^Round 2:/)).toBeVisible();
});

test("how it works has its own address and the same round by round demo", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "How it works" }).first().click();
  await expect(page).toHaveURL(/\/how-it-works$/);
  await page.getByRole("button", { name: "First round" }).click();
  await expect(page.getByText(/^Round 1:/)).toBeVisible();
  const next = page.getByRole("button", { name: "Next round" });
  while (await next.count()) await next.click();
  await expect(page.getByText(/two sides/i).first()).toBeVisible();
});
