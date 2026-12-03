import { expect, test } from "@playwright/test";

// Harness check: the production build is served and a fresh browser lands on the Account page.
test("a fresh browser sees the Account page's three choices", async ({ page }) => {
	await page.goto("/");
	await expect(page.getByRole("button", { name: "Log in" })).toBeVisible();
	await expect(page.getByRole("button", { name: "Create account" })).toBeVisible();
	await expect(page.getByRole("button", { name: "Use offline" })).toBeVisible();
});
