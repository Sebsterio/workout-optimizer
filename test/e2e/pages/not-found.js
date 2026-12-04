import { expect } from "@playwright/test";

export class NotFound {
	constructor(page) {
		this.page = page;
		this.heading = page.getByRole("heading", { name: "Page not found" });
		this.homeLink = page.getByRole("link", { name: "Go to the tracker" });
	}

	async expectShown() {
		await expect(this.heading).toBeVisible();
	}
}
