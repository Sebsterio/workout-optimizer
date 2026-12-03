import { expect, test } from "@playwright/test";
import { AccountPage } from "./pages/account.js";

// #66 (https://github.com/Sebsterio/workout-optimizer/issues/66): the Input component's labels aren't linked to their
// controls, so a labelled field has no accessible name.
const ISSUE = "https://github.com/Sebsterio/workout-optimizer/issues/66";

test("#66: the register form's fields can't be found by their labels today", async ({ page }) => {
	const account = new AccountPage(page);
	await account.goto();
	await account.openRegisterForm();

	for (const label of ["Name", "Email", "Password"]) {
		await expect(account.field(label)).toBeVisible();
		await expect(account.fieldByAccessibleLabel(label)).toHaveCount(0);
	}
});

test("#66: the register form's fields can be found by their labels", async ({ page }) => {
	test.fail();
	test.info().annotations.push({ type: "issue", description: ISSUE });

	const account = new AccountPage(page);
	await account.goto();
	await account.openRegisterForm();

	for (const label of ["Name", "Email", "Password"]) {
		await expect(account.fieldByAccessibleLabel(label)).toBeVisible({ timeout: 2000 });
	}
});
