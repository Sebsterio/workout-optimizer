import { expect, test } from "./fixtures.js";
import { AccountPage } from "./pages/account.js";
import { App } from "./pages/app.js";
import { ProgramEditor } from "./pages/program-editor.js";
import { ProgramsPage } from "./pages/programs.js";

// #54 (https://github.com/Sebsterio/workout-optimizer/issues/54): /edit-program with no program selected crashes
// the page instead of rendering something usable.
const ISSUE = "https://github.com/Sebsterio/workout-optimizer/issues/54";

// The crash is the known exception to the console fixture: the uncaught error
test.use({ allowConsole: [{ pattern: /Cannot destructure property/, issue: ISSUE }] });

// Returns the uncaught page errors raised by the /edit-program load only.
async function openEditProgramDirectly(page) {
	const account = new AccountPage(page);
	await account.goto();
	await account.useOffline();
	await new App(page).expectHeaderVisible();

	const errors = [];
	page.on("pageerror", (err) => errors.push(err.message));
	// A full page load, so nothing has selected a program to edit
	await page.goto("/edit-program");
	return errors;
}

test("#54: /edit-program with no program selected crashes today (the page renders nothing and throws)", async ({ page }) => {
	const errors = await openEditProgramDirectly(page);

	// ProgramMenu destructures the edited program, which is undefined
	await expect.poll(() => errors.join("\n")).toMatch(/destructure/);
	await new ProgramEditor(page).expectNotRendered();
	await new App(page).expectMainEmpty();
});

test("#54: /edit-program with no program selected should render something usable", async ({ page }) => {
	test.fail();
	test.info().annotations.push({ type: "issue", description: ISSUE });

	await openEditProgramDirectly(page);

	// Wanted: the editor, or a redirect to the Programs page
	const editor = new ProgramEditor(page);
	const programs = new ProgramsPage(page);
	await expect(editor.heading.or(programs.heading)).toBeVisible({ timeout: 3000 });
});
