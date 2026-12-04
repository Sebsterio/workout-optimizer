import { expect, test } from "./fixtures.js";
import { AccountPage } from "./pages/account.js";
import { App } from "./pages/app.js";
import { NotFound } from "./pages/not-found.js";
import { ProgramEditor } from "./pages/program-editor.js";
import { ProgramsPage } from "./pages/programs.js";

// #54 (https://github.com/Sebsterio/workout-optimizer/issues/54): the editor with no program selected used to crash
// the page. The program id is in the URL now, so the old /edit-program URL redirects to the Programs page and an
// unknown id shows the not-found view.

async function startOffline(page) {
	const account = new AccountPage(page);
	await account.goto();
	await account.useOffline();
	await new App(page).expectHeaderVisible();
}

test("#54: /edit-program with no program selected redirects to the Programs page", async ({ page }) => {
	await startOffline(page);

	// A full page load, so nothing has selected a program to edit
	await new ProgramEditor(page).gotoLegacy();

	await new ProgramsPage(page).expectOpen();
	await new ProgramEditor(page).expectNotRendered();
});

test("an unknown program id shows the not-found view instead of the editor", async ({ page }) => {
	await startOffline(page);

	await new ProgramEditor(page).goto(`no-such-program-${Date.now()}`);

	const notFound = new NotFound(page);
	await notFound.expectShown();
	await expect(notFound.homeLink).toBeVisible();
	await new ProgramEditor(page).expectNotRendered();
	// The header stays, so the user can navigate away
	await new App(page).expectHeaderVisible();
});
