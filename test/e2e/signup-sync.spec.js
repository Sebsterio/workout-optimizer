import { expect, test } from "./fixtures.js";
import { App } from "./pages/app.js";
import { AccountPage } from "./pages/account.js";
import { ApiLog } from "./pages/network.js";
import { ProgramsPage } from "./pages/programs.js";
import { TrackerPage } from "./pages/tracker.js";

test("sign up, sync an entry, reload, and see it from a second browser", async ({ page, newContext, watch }) => {
	const stamp = Date.now();
	const user = { name: `Sync ${stamp}`, email: `sync-${stamp}@example.com`, password: "secret-pass-1" };

	const api = new ApiLog(page);
	const app = new App(page);
	const account = new AccountPage(page);
	const tracker = new TrackerPage(page);

	// A fresh load checks for a session
	await account.goto();
	await account.expectChoices();
	// Better Auth answers 200 with a null body when there is no session (it was a 401 before step 8)
	expect((await api.waitFor("GET", "/api/auth/get-session")).status).toBe(200);

	// Register
	await account.register(user);
	// Registering lands on the tracker
	await tracker.expectVisible();
	await tracker.expectSync("synced");
	await app.goTo("Account");
	await account.expectWelcome(user.name);
	expect((await api.waitFor("POST", "/api/auth/sign-up/email")).status).toBe(200);
	expect((await api.waitFor("POST", "/api/log/create")).status).toBe(201);
	expect((await api.waitFor("POST", "/api/programs-list")).status).toBe(201);

	// An entry signed in is sent to the server
	await app.goTo("Tracker");
	await tracker.expectVisible();
	await tracker.addEntry({ field: "arms", level: "Hard" });
	await tracker.expectEntry("arms");
	expect((await api.waitFor("POST", "/api/log/entry")).status).toBe(200);

	// Reload: the session is restored from its cookie and both collections sync
	const beforeReload = api.mark();
	await page.reload();
	await tracker.expectVisible();
	await tracker.expectEntry("arms");
	expect((await api.waitFor("POST", "/api/log/sync", { after: beforeReload })).status).toBeLessThan(300);
	expect((await api.waitFor("POST", "/api/programs/sync", { after: beforeReload })).status).toBeLessThan(300);
	await tracker.expectSync("synced");
	expect(api.entries.filter((e) => e.method === "GET" && e.path === "/api/auth/get-session").map((e) => e.status)).toEqual([200, 200]);

	// The standard program is a public template, so registering uploads no program (see the #42 test below)
	expect(api.requested("POST", "/api/program/update")).toBe(0);

	// A second, fresh browser context logs in with the same account
	const second = await newContext();
	try {
		const page2 = await second.newPage();
		watch(page2);
		const api2 = new ApiLog(page2);
		const app2 = new App(page2);
		const account2 = new AccountPage(page2);
		const tracker2 = new TrackerPage(page2);

		await account2.goto();
		await account2.login(user);
		await tracker2.expectVisible();
		expect((await api2.waitFor("POST", "/api/auth/sign-in/email")).status).toBe(200);

		await tracker2.expectEntry("arms");
		await tracker2.expectSync("synced");
		await app2.goTo("Account");
		await account2.expectWelcome(user.name);
	} finally {
		await second.close();
	}
});

// #42 (https://github.com/Sebsterio/workout-optimizer/issues/42): updating a program that has no remote copy yet is
// meant to fall back to creating it, but the request rejects on 404 first, so the fallback never runs. This happens
// when a program made offline is uploaded by registering.
test("registering after editing offline: the program upload hits a 404 and is never created (#42)", async ({ page }) => {
	const stamp = Date.now();
	const user = { name: `Late ${stamp}`, email: `late-${stamp}@example.com`, password: "secret-pass-2" };

	const api = new ApiLog(page);
	const app = new App(page);
	const account = new AccountPage(page);
	const programs = new ProgramsPage(page);

	await account.goto();
	await account.useOffline();
	await app.goTo("Programs");
	await programs.expectOpen();
	await programs.duplicate("Standard program");
	await programs.expectListed("Standard program (copy)");
	expect(api.requestedPaths("/api/program")).toEqual([]);

	await app.goTo("Account");
	await account.register(user);
	expect((await api.waitFor("POST", "/api/auth/sign-up/email")).status).toBe(200);
	expect((await api.waitFor("POST", "/api/program/update")).status).toBe(404);
	// Since M4 step 7 the 404 is the contract's `not_found` error (approved on #93), so its message is shown; before,
	// the 404 had no body and the failure was silent.
	await account.expectWelcome(user.name);
	await expect(app.alertText()).toHaveText("Program not found");
	expect(api.requested("POST", "/api/program/create")).toBe(0);
});
