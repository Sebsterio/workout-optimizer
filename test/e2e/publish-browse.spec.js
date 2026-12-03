import { expect, test } from "@playwright/test";
import { AccountPage } from "./pages/account.js";
import { App } from "./pages/app.js";
import { ApiLog } from "./pages/network.js";
import { ProgramEditor } from "./pages/program-editor.js";
import { ProgramsPage } from "./pages/programs.js";

// These two tests share the server's database and the first one needs it to hold no public program yet, so they run
// in this order and nothing else in the suite publishes. Re-running against a reused server (a leftover :5055
// process) breaks the first test, because the earlier run's program is still published.
test.describe.configure({ mode: "serial" });

test("the public list before anything is published: the API answers 404 and an alert says No programs found", async ({ page }) => {
	const api = new ApiLog(page);
	const app = new App(page);
	const account = new AccountPage(page);
	const programs = new ProgramsPage(page);

	await account.goto();
	await account.useOffline();
	await app.goTo("Programs");
	await programs.expectOpen();
	await programs.openPublic();

	expect((await api.waitFor("GET", "/api/programs/public")).status).toBe(404);
	await expect(programs.moreButton()).toBeVisible();
	await expect(page.locator(".snippet")).toHaveCount(0);
	// The 404 is shown to the user as an error alert
	await expect(app.alertText()).toHaveText("No programs found");
});

test("publish a program, find it under Public with its author, view it and save it", async ({ page }) => {
	const stamp = Date.now();
	const programName = `Published ${stamp}`;

	const api = new ApiLog(page);
	const app = new App(page);
	const account = new AccountPage(page);
	const programs = new ProgramsPage(page);
	const editor = new ProgramEditor(page);

	const user = await account.signUp("Author");
	await app.goTo("Programs");
	await programs.expectOpen();

	// Make a private copy under a unique name and publish it
	await programs.duplicate("Standard program");
	await programs.edit("Standard program (copy)");
	await editor.expectOpen();
	await editor.rename(programName);
	await editor.save();
	expect((await api.waitFor("POST", "/api/program/update")).status).toBe(200);

	await editor.publish();
	await editor.expectPublished();
	expect((await api.waitFor("POST", "/api/program/publish")).status).toBeLessThan(300);

	// Public list: name and author (the registered user's name)
	await editor.done();
	await programs.expectOpen();
	await programs.openPublic();
	await programs.expectPublicRow(programName, user.name);

	// View opens a preview with Back / Save / Activate
	await programs.view(programName);
	const preview = programs.preview();
	await expect(preview.title).toHaveText(programName);
	await expect(preview.saveButton).toHaveText("Save");
	await expect(preview.activateButton).toHaveText("Activate");

	// Save adds it to the private list
	await preview.save();
	await expect(preview.root).toHaveCount(0);
	await programs.openPrivate();
	// Two rows share the name: the author's private original and the saved public copy (a separate program)
	await programs.expectListed(programName, 2);
});
