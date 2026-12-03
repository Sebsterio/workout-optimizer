import { expect } from "@playwright/test";
import { labelledInput } from "./fields.js";

export class ProgramEditor {
	constructor(page) {
		this.page = page;
		this.heading = page.getByRole("heading", { name: "Edit Program" });
		this.nameInput = labelledInput(page, "Program Name:");
		this.descriptionInput = labelledInput(page, "Description:");
		this.saveButton = page.getByRole("button", { name: "Save", exact: true });
		this.cancelButton = page.getByRole("button", { name: "Cancel", exact: true });
		this.doneButton = page.getByRole("button", { name: "Done", exact: true });
		this.publishButton = page.getByRole("button", { name: /^(Publish|Publishing|Published)$/ });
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
		return labelledInput(this.page.locator(".modal"), "description");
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
