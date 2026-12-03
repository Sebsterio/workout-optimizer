import { test } from "@playwright/test";
import { AccountPage } from "./pages/account.js";

// Harness check: the production build is served and a fresh browser lands on the Account page.
test("a fresh browser sees the Account page's three choices", async ({ page }) => {
	const account = new AccountPage(page);
	await account.goto();
	await account.expectChoices();
});
