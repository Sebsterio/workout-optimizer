import { expect, test } from "./fixtures.js";
import { AccountPage } from "./pages/account.js";
import { App } from "./pages/app.js";
import { ApiLog } from "./pages/network.js";
import { ProtocolEditor } from "./pages/protocol-editor.js";
import { ProtocolsPage } from "./pages/protocols.js";

test("P-5, P-15, P-25: duplicate the standard protocol, rename it, change descriptions, and keep it after a reload", async ({
	page,
}) => {
	const stamp = Date.now();
	const copyName = `Copy ${stamp}`;
	const description = `Described ${stamp}`;
	const armsNote = `Arms note ${stamp}`;

	const api = new ApiLog(page);
	const app = new App(page);
	const account = new AccountPage(page);
	const protocols = new ProtocolsPage(page);
	const editor = new ProtocolEditor(page);

	await account.signUp("Editor");
	await app.goTo("Protocols");
	await protocols.expectOpen();
	await expect(page).toHaveURL(/\/protocols\/private$/);
	await protocols.expectListed("Standard protocol");

	// Duplicate: the copy is saved on the device and the sync service sends it
	await protocols.duplicate("Standard protocol");
	await protocols.expectListed("Standard protocol (copy)");
	expect(
		(
			await api.waitForPush(
				(c) => c.type === "protocol" && c.data?.name === "Standard protocol (copy)"
			)
		).status
	).toBe(200);

	// Rename and describe
	await protocols.edit("Standard protocol (copy)");
	await editor.expectOpen();
	await expect(page).toHaveURL(editor.urlPattern);
	await expect(editor.saveButton).toBeDisabled();
	await editor.rename(copyName);
	await editor.describe(description);
	await expect(editor.saveButton).toBeEnabled();
	await editor.save();
	await expect(editor.saveButton).toBeDisabled();
	// The edit goes up with the next sync, to the absolute "/api/sync" (#44: the editor's nested URL once broke
	// relative paths)
	expect(
		(
			await api.waitForPush(
				(c) =>
					c.type === "protocol" && c.data?.name === copyName && c.data?.description === description
			)
		).status
	).toBe(200);

	// Edit one target's description through the "Edit Target" modal
	await editor.editTarget("arms");
	await editor.targetDescription().fill(armsNote);
	await editor.saveTarget();
	expect(
		(
			await api.waitForPush(
				(c) =>
					c.type === "protocol" &&
					c.data?.targets.some((f) => f.name === "arms" && f.description === armsNote)
			)
		).status
	).toBe(200);

	// Reload: the protocol is read from the device's database
	const beforeReload = api.mark();
	await page.reload();
	await editor.expectOpen();
	await expect(editor.nameInput).toHaveValue(copyName);
	await expect(editor.descriptionInput).toHaveValue(description);
	await editor.editTarget("arms");
	await expect(editor.targetDescription()).toHaveValue(armsNote);
	await editor.cancelTarget();
	expect((await api.waitFor("POST", "/api/sync", { after: beforeReload })).status).toBeLessThan(
		300
	);

	await editor.done();
	await protocols.expectOpen();
	await protocols.expectListed(copyName);
	await protocols.expectListed("Standard protocol");
	await expect(protocols.row("Standard protocol (copy)")).toHaveCount(0);
});
