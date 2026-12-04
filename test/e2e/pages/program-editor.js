import { expect } from "@playwright/test";

export class ProgramEditor {
	// The editor's URL is /programs/<id>/edit
	static urlPattern = /\/programs\/[^/]+\/edit$/;
	// The URL from before ids were in it; it redirects to the programs page
	static legacyPath = "/edit-program";

	static pathFor(programId) {
		return `/programs/${programId}/edit`;
	}

	constructor(page) {
		this.page = page;
		this.urlPattern = ProgramEditor.urlPattern;
		this.heading = page.getByRole("heading", { name: "Edit Program" });
		this.nameInput = page.getByLabel("Program Name:", { exact: true });
		this.descriptionInput = page.getByLabel("Description:", { exact: true });
		this.saveButton = page.getByRole("button", { name: "Save", exact: true });
		this.cancelButton = page.getByRole("button", { name: "Cancel", exact: true });
		this.doneButton = page.getByRole("button", { name: "Done", exact: true });
		this.publishButton = page.getByRole("button", { name: /^(Publish|Publishing|Published)$/ });
	}

	// A full page load of the editor for `programId`
	async goto(programId) {
		await this.page.goto(ProgramEditor.pathFor(programId));
	}

	async gotoLegacy() {
		await this.page.goto(ProgramEditor.legacyPath);
	}

	async expectOpen() {
		await expect(this.heading).toBeVisible();
	}

	async expectNotRendered() {
		await expect(this.heading).toHaveCount(0);
	}

	async rename(name) {
		await this.nameInput.fill(name);
	}

	async describe(text) {
		await this.descriptionInput.fill(text);
	}

	async save() {
		await this.saveButton.click();
	}

	async publish() {
		await this.publishButton.click();
	}

	async expectPublished() {
		await expect(this.publishButton).toHaveText("Published");
		await expect(this.publishButton).toBeDisabled();
	}

	async done() {
		await this.doneButton.click();
	}

	// ----- fields -----

	fieldRow(name) {
		return this.page
			.locator(".snippet")
			.filter({ has: this.page.getByText(name, { exact: true }) });
	}

	async editField(name) {
		await this.fieldRow(name).getByRole("button", { name: "Edit" }).click();
		await expect(this.page.getByRole("heading", { name: "Edit Field" })).toBeVisible();
	}

	// Inside the "Edit Field" modal (Description tab)
	fieldDescription() {
		return this.page.locator(".modal").getByLabel("description", { exact: true });
	}

	async cancelField() {
		await this.page.locator(".modal").getByRole("button", { name: "Cancel", exact: true }).click();
		await expect(this.page.getByRole("heading", { name: "Edit Field" })).toHaveCount(0);
	}

	async saveField() {
		await this.page.locator(".modal").getByRole("button", { name: "Save", exact: true }).click();
		await expect(this.page.getByRole("heading", { name: "Edit Field" })).toHaveCount(0);
	}
}
