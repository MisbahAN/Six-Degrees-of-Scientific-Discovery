import { expect, test } from "@playwright/test";

// Every /api request fails, as when the host is asleep: only the stored names can answer.
test.beforeEach(async ({ page }) => {
  await page.route("**/api/**", (route) => route.abort());
  const loaded = page.waitForResponse(/names\.json/);
  await page.goto("/");
  await loaded;
  await page.waitForTimeout(100); // the response is parsed and stored right after it arrives
});

const cases: [string, string][] = [
  ["newto", "Isaac Newton"],
  ["einst", "Albert Einstein"],
  ["curi", "Marie Curie"],
  ["penici", "penicillin"],
];

for (const [typed, first] of cases) {
  test(`"${typed}" shows ${first} first from the stored names`, async ({ page }) => {
    await page.getByRole("combobox", { name: "To" }).fill(typed);
    await expect(page.getByRole("option").first()).toContainText(first, { timeout: 200 });
  });
}

test('"franklin" includes Rosalind Franklin', async ({ page }) => {
  await page.getByRole("combobox", { name: "To" }).fill("franklin");
  await expect(page.getByRole("option", { name: /Rosalind Franklin/ })).toBeVisible({ timeout: 200 });
});

test("the dropdown shows the same dates as the card", async ({ page }) => {
  await page.getByRole("combobox", { name: "To" }).fill("newto");
  await expect(page.getByRole("option").first()).toContainText("1642–1727", { timeout: 200 });
});

test("an unknown name says so once the server has answered", async ({ page }) => {
  await page.unroute("**/api/**");
  await page.route("**/api/search**", (route) => route.fulfill({ json: { results: [] } }));
  await page.getByRole("combobox", { name: "To" }).fill("zzqx");
  await expect(page.getByRole("status").filter({ hasText: "No match for" })).toContainText("zzqx");
});

test("a silent server gets a waking message after a second", async ({ page }) => {
  await page.getByRole("combobox", { name: "To" }).fill("zzqx");
  await expect(page.getByText("Searching more names, the server is waking up")).toBeVisible({ timeout: 3_000 });
});
