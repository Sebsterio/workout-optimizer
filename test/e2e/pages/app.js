import { expect } from "@playwright/test";

// The page chrome shared by every screen: header navigation, the alert bar.
export class App {
	constructor(page) {
		this.page = page;
		// Each nav link holds an img (alt = name) and a span with the same text, so its accessible name is doubled
		// ("Tracker Tracker"); match the link by role and a name prefix.
		this.header = page.locator("header");
	}

	navLink(name) {
		return this.header.getByRole("link", { name: new RegExp(`^${name} ${name}$`) });
	}

	async goTo(name) {
		await this.navLink(name).click();
	}

	async expectHeaderVisible() {
		await expect(this.navLink("Tracker")).toBeVisible();
	}

	async expectHeaderGone() {
		await expect(this.header).toHaveCount(0);
	}

	// The red bar's error message. The element doesn't exist when there is no error, so check absence with
	// toHaveCount(0).
	alertText() {
		return this.page.locator(".alert__message");
	}

	// After an uncaught render error React unmounts the whole tree, so nothing is left inside <main> (or no <main>).
	async expectMainEmpty() {
		await expect(this.page.locator("main *")).toHaveCount(0);
	}
}
