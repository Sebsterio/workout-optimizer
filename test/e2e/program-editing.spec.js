import { expect, test } from "./fixtures.js";
import { AccountPage } from "./pages/account.js";
import { App } from "./pages/app.js";
import { ApiLog } from "./pages/network.js";
import { ProgramEditor } from "./pages/program-editor.js";
import { ProgramsPage } from "./pages/programs.js";

test("duplicate the standard program, rename it, change descriptions, and keep it after a reload", async ({ page }) => {
	const stamp = Date.now();
	const copyName = `Copy ${stamp}`;
	const description = `Described ${stamp}`;
	const armsNote = `Arms note ${stamp}`;

	const api = new ApiLog(page);
	const app = new App(page);
	const account = new AccountPage(page);
	const programs = new ProgramsPage(page);
	const editor = new ProgramEditor(page);

	await account.signUp("Editor");
	await app.goTo("Programs");
	await programs.expectOpen();
	await expect(page).toHaveURL(/\/programs\/private$/);
	await programs.expectListed("Standard program");

	// Duplicate: the copy is saved on the device and the sync service sends it
	const beforeDuplicate = api.mark();
	await programs.duplicate("Standard program");
	await programs.expectListed("Standard program (copy)");
	expect((await api.waitFor("POST", "/api/sync", { after: beforeDuplicate })).status).toBe(200);
	expect(api.pushed().some((c) => c.type === "program" && c.data?.name === "Standard program (copy)")).toBe(true);

	// Rename and describe
	await programs.edit("Standard program (copy)");
	await editor.expectOpen();
	await expect(page).toHaveURL(editor.urlPattern);
	await expect(editor.saveButton).toBeDisabled();
	await editor.rename(copyName);
	await editor.describe(description);
	await expect(editor.saveButton).toBeEnabled();
	const beforeSave = api.mark();
	await editor.save();
	await expect(editor.saveButton).toBeDisabled();
	// The edit goes up with the next sync, to the absolute "/api/sync" (#44: the editor's nested URL once broke
	// relative paths)
	expect((await api.waitFor("POST", "/api/sync", { after: beforeSave })).status).toBe(200);
	expect(api.pushed().some((c) => c.type === "program" && c.data?.name === copyName && c.data?.description === description)).toBe(true);

	// Edit one field's description through the "Edit Field" modal
	await editor.editField("arms");
	await editor.fieldDescription().fill(armsNote);
	const beforeFieldSave = api.mark();
	await editor.saveField();
	expect((await api.waitFor("POST", "/api/sync", { after: beforeFieldSave })).status).toBe(200);
	expect(
		api.pushed().some((c) => c.type === "program" && c.data?.fields.some((f) => f.name === "arms" && f.description === armsNote))
	).toBe(true);

	// Reload: the program is read from the device's database
	const beforeReload = api.mark();
	await page.reload();
	await editor.expectOpen();
	await expect(editor.nameInput).toHaveValue(copyName);
	await expect(editor.descriptionInput).toHaveValue(description);
	await editor.editField("arms");
	await expect(editor.fieldDescription()).toHaveValue(armsNote);
	await editor.cancelField();
	expect((await api.waitFor("POST", "/api/sync", { after: beforeReload })).status).toBeLessThan(300);

	await editor.done();
	await programs.expectOpen();
	await programs.expectListed(copyName);
	await programs.expectListed("Standard program");
	await expect(programs.row("Standard program (copy)")).toHaveCount(0);
});
