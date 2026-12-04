import { expect, test } from "./fixtures.js";
import { AccountPage } from "./pages/account.js";
import { App } from "./pages/app.js";
import { ApiLog } from "./pages/network.js";
import { TrackerPage } from "./pages/tracker.js";

test("log out clears the session and local data; going offline afterwards starts empty", async ({ page }) => {
	const api = new ApiLog(page);
	const app = new App(page);
	const account = new AccountPage(page);
	const tracker = new TrackerPage(page);

	await account.signUp("Leaver");
	await tracker.addEntry({ field: "chest", level: "Light" });
	await tracker.expectEntry("chest");
	expect((await api.waitFor("POST", "/api/log/entry")).status).toBe(200);
	expect(await account.storedKeyCount()).toBeGreaterThan(0);

	await app.goTo("Account");
	const requestsBefore = api.requests.length;
	await account.logOut();

	// Back to the three choices and no header; the only request is the one that ends the session on the server
	await account.expectChoices();
	await app.expectHeaderGone();
	expect((await api.waitFor("POST", "/api/auth/sign-out")).status).toBe(200);
	expect(api.requests.slice(requestsBefore)).toEqual([{ method: "POST", path: "/api/auth/sign-out" }]);

	// Reload: still logged out
	await page.reload();
	await account.expectChoices();
	await app.expectHeaderGone();

	// Offline mode starts from a clean slate
	// The URL is still /account, so offline mode opens on the Account page; go to the tracker from there
	await account.useOffline();
	await app.expectHeaderVisible();
	await app.goTo("Tracker");
	await tracker.expectVisible();
	await tracker.expectNoEntry("chest");
	await expect(tracker.activityCount()).toHaveCount(0);
	await tracker.expectSync("disabled");
});
