import { expect } from "@playwright/test";

// The tracker grid: a sticky column of targets on the left and one column per day.
// Nothing here has an accessible role, so cells are located by structure (class names of the current client).
export class TrackerPage {
	constructor(page) {
		this.page = page;
		this.syncIcon = page.locator(".mini-spinner img");
		this.modalTitle = page.getByRole("heading", { name: /^(Add|Edit) entry$/ });
	}

	async goto() {
		await this.page.goto("/");
	}

	async expectVisible() {
		await expect(this.target("arms")).toBeVisible();
	}

	target(name) {
		// eslint-disable-next-line no-restricted-syntax -- #34: a fixed test label, never user input
		return this.page.locator(".tracker-target").filter({ hasText: new RegExp(`^${name}$`) });
	}

	// The cell for a target in today's column. Rows line up by index across the side column and day columns.
	async todayCell(target) {
		const names = await this.page
			.locator(".tracker-column--side .tracker-target")
			.allTextContents();
		const row = names.indexOf(target);
		if (row < 0) throw new Error(`No target "${target}" in: ${names.join(", ")}`);
		return this.page
			.locator(".tracker-column--today .tracker-column__cell")
			.nth(row)
			.locator(".entry");
	}

	// Opens the Entry modal ("Add entry", M-1) on today's cell and picks a level (which saves and closes, M-12)
	async addEntry({ target, level }) {
		await (await this.todayCell(target)).click();
		await expect(this.modalTitle).toHaveText("Add entry");
		// eslint-disable-next-line no-restricted-syntax -- #34: a fixed test label, never user input
		await this.page.getByRole("button", { name: new RegExp(`^${level} Recovery:`) }).click();
		await expect(this.modalTitle).toHaveCount(0);
	}

	async expectEntry(target) {
		await expect(await this.todayCell(target)).toHaveClass(/entry--activity/);
	}

	async expectNoEntry(target) {
		await expect(await this.todayCell(target)).not.toHaveClass(/entry--activity/);
	}

	// Number of cells with an exercise logged, across all rendered days
	activityCount() {
		return this.page.locator(".entry--activity");
	}

	async expectSync(state) {
		const alt = {
			disabled: "Sync disabled",
			synced: "Log synced",
			syncing: "Log syncing",
			notSynced: "Log not synced",
		}[state];
		await expect(this.syncIcon).toHaveAttribute("alt", alt);
	}

	syncState() {
		return this.syncIcon.getAttribute("alt");
	}
}
