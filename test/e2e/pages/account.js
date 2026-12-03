import { expect } from "@playwright/test";
import { labelledInput } from "./fields.js";

export class AccountPage {
	constructor(page) {
		this.page = page;
		this.logIn = page.getByRole("button", { name: "Log in", exact: true });
		this.createAccount = page.getByRole("button", { name: "Create account", exact: true });
		this.useOfflineButton = page.getByRole("button", { name: "Use offline", exact: true });
		this.logOutButton = page.getByRole("button", { name: "Log out", exact: true });
	}

	async goto() {
		await this.page.goto("/");
	}

	async expectChoices() {
		await expect(this.logIn).toBeVisible();
		await expect(this.createAccount).toBeVisible();
		await expect(this.useOfflineButton).toBeVisible();
	}

	async useOffline() {
		await this.useOfflineButton.click();
	}

	// Fills and submits the register form; the caller waits for whatever responses it cares about
	async openRegisterForm() {
		await this.createAccount.click();
		await expect(this.page.getByRole("button", { name: "Register", exact: true })).toBeVisible();
	}

	// The register form's field, found the way a screen reader would: by its label. See #66.
	fieldByAccessibleLabel(label) {
		return this.page.getByLabel(label, { exact: true });
	}

	// The same field, found through the wrapper that holds the label and the control.
	field(label) {
		return labelledInput(this.page, label);
	}

	async register({ name, email, password }) {
		await this.createAccount.click();
		await labelledInput(this.page, "Name").fill(name);
		await labelledInput(this.page, "Email").fill(email);
		await labelledInput(this.page, "Password").fill(password);
		await this.page.getByRole("button", { name: "Register", exact: true }).click();
	}

	// Registers a unique user and waits until the app has moved on to the tracker. Returns the user.
	async signUp(prefix) {
		const stamp = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
		const user = { name: `${prefix} ${stamp}`, email: `${prefix.toLowerCase().replace(/\W+/g, "-")}-${stamp}@example.com`, password: "secret-pass-1" };
		await this.goto();
		await this.register(user);
		await expect(this.page.locator(".tracker-field").first()).toBeVisible();
		return user;
	}

	async login({ email, password }) {
		await this.logIn.click();
		await labelledInput(this.page, "Email").fill(email);
		await labelledInput(this.page, "Password").fill(password);
		await this.page.getByRole("button", { name: "Login", exact: true }).click();
	}

	async expectWelcome(name) {
		await expect(this.page.getByRole("heading", { name: `Welcome, ${name}` })).toBeVisible();
		await expect(this.logOutButton).toBeVisible();
	}

	// Number of keys the app keeps in localStorage (session token, persisted redux state)
	storedKeyCount() {
		return this.page.evaluate(() => Object.keys(localStorage).length);
	}

	async logOut() {
		await this.logOutButton.click();
	}
}
