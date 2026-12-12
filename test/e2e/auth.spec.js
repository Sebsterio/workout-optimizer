// M4 step 8 (#94, ADR 0024): the session is an httpOnly cookie; no token is kept in client storage; sign-out and account
// deletion really end the session. One test, so the account's sign-ups and sign-ins stay under the rate limit (3 per
// 10 s per IP; the fixtures give each test its own IP).
import { expect, test } from "./fixtures.js";
import { AccountPage } from "./pages/account.js";
import { App } from "./pages/app.js";
import { ApiLog } from "./pages/network.js";

const SESSION_COOKIE = /session_token/;

// Fails when localStorage or sessionStorage holds a `token` key, or any value containing the session token
async function expectNoTokenInStorage(account) {
	const cookie = (await account.cookies()).find((c) => SESSION_COOKIE.test(c.name));
	expect(cookie, "a session cookie").toBeDefined();
	const secrets = new Set([
		cookie.value,
		decodeURIComponent(cookie.value),
		decodeURIComponent(cookie.value).split(".")[0],
	]);

	const storage = await account.storage();
	for (const area of [storage.local, storage.session]) {
		for (const [key, value] of Object.entries(area)) {
			expect(key.toLowerCase(), `storage key ${key}`).not.toContain("token");
			for (const secret of secrets)
				expect(value, `value of storage key ${key}`).not.toContain(secret);
			expect(value, `value of storage key ${key}`).not.toMatch(/"token"\s*:/);
		}
	}

	// The local database (IndexedDB) holds the user's data and the sync state, and no token either
	const { json } = await account.localData();
	for (const secret of secrets) expect(json, "IndexedDB content").not.toContain(secret);
	expect(json, "IndexedDB content").not.toMatch(/"token"\s*:/);
}

async function expectHttpOnlySession(account) {
	const cookie = (await account.cookies()).find((c) => SESSION_COOKIE.test(c.name));
	expect(cookie, "a session cookie").toBeDefined();
	expect(cookie.httpOnly).toBe(true);
	expect(cookie.sameSite).toBe("Lax");
	expect(await account.scriptVisibleCookies()).not.toMatch(SESSION_COOKIE);
}

test("the session is an httpOnly cookie with no token in storage; sign-out and account deletion end it", async ({
	page,
}) => {
	const api = new ApiLog(page);
	const app = new App(page);
	const account = new AccountPage(page);

	// Sign up
	const user = await account.signUp("Session");
	await expectHttpOnlySession(account);
	await expectNoTokenInStorage(account);

	// Sign out ends the session: after a reload the app is signed out, and the cookie is gone
	await app.goTo("Account");
	await account.logOut();
	await account.expectChoices();
	await page.reload();
	await account.expectChoices();
	expect((await account.cookies()).find((c) => SESSION_COOKIE.test(c.name))?.value ?? "").toBe("");

	// Sign in again: same guarantees
	await account.login(user);
	await app.goTo("Account");
	await account.expectWelcome(user.name);
	await expectHttpOnlySession(account);
	await expectNoTokenInStorage(account);

	// A wrong password deletes nothing: the alert shows and the account is still signed in
	await account.openDeleteForm();
	await account.confirmDelete("not-the-password");
	await expect(app.alertText()).toBeVisible();
	await page.reload();
	await app.goTo("Account");
	await account.expectWelcome(user.name);

	// The right password deletes the account and signs out
	await account.openDeleteForm();
	const beforeDelete = api.mark();
	await account.confirmDelete(user.password);
	expect((await api.waitFor("POST", "/api/auth/delete-user", { after: beforeDelete })).status).toBe(
		200
	);
	await account.expectChoices();
	await page.reload();
	await account.expectChoices();
	// The device's data was cleared with the account: the starter protocol only
	expect(await account.localCounts()).toMatchObject({ protocols: 1, entries: 0 });

	// ... and the deleted user can't sign in again
	const beforeLogin = api.mark();
	await account.login(user);
	expect(
		(await api.waitFor("POST", "/api/auth/sign-in/email", { after: beforeLogin })).status
	).toBe(401);
	await expect(app.alertText()).toBeVisible();
	await expect(app.header).toHaveCount(0);
});
