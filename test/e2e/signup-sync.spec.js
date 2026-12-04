import { expect, test } from "./fixtures.js";
import { App } from "./pages/app.js";
import { AccountPage } from "./pages/account.js";
import { ApiLog } from "./pages/network.js";
import { ProgramEditor } from "./pages/program-editor.js";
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
	// The device's data is synced in one call (ADR 0020)
	expect((await api.waitFor("POST", "/api/sync")).status).toBe(200);

	// An entry made signed in is sent to the server by the sync service, a moment after it is saved
	await app.goTo("Tracker");
	await tracker.expectVisible();
	const beforeEntry = api.mark();
	await tracker.addEntry({ field: "arms", level: "Hard" });
	await tracker.expectEntry("arms");
	expect((await api.waitFor("POST", "/api/sync", { after: beforeEntry })).status).toBe(200);
	await tracker.expectSync("synced");
	expect(api.pushed().filter((c) => c.type === "logEntry").map((c) => c.data.fieldId)).toEqual(["standard-arms"]);

	// Reload: the session is restored from its cookie, the entry is still there and the sync runs again
	const beforeReload = api.mark();
	await page.reload();
	await tracker.expectVisible();
	await tracker.expectEntry("arms");
	expect((await api.waitFor("POST", "/api/sync", { after: beforeReload })).status).toBe(200);
	await tracker.expectSync("synced");
	expect(api.entries.filter((e) => e.method === "GET" && e.path === "/api/auth/get-session").map((e) => e.status)).toEqual([200, 200]);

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

// #42 (https://github.com/Sebsterio/workout-optimizer/issues/42, superseded by per-record sync in M4 step 10): a program
// made offline used to be lost when registering, because the update of a program with no remote copy rejected on 404
// before the fallback to creating it. Every program is a record now, and registering uploads them all.
test("registering after editing offline uploads the edited program, and it is there on a second browser", async ({ page, newContext, watch }) => {
	const stamp = Date.now();
	const user = { name: `Late ${stamp}`, email: `late-${stamp}@example.com`, password: "secret-pass-2" };
	const copyName = `Offline copy ${stamp}`;

	const api = new ApiLog(page);
	const app = new App(page);
	const account = new AccountPage(page);
	const programs = new ProgramsPage(page);
	const editor = new ProgramEditor(page);

	await account.goto();
	await account.useOffline();
	await app.goTo("Programs");
	await programs.expectOpen();
	await programs.duplicate("Standard program");
	await programs.expectListed("Standard program (copy)");
	await programs.edit("Standard program (copy)");
	await editor.expectOpen();
	await editor.rename(copyName);
	await editor.save();
	await editor.done();
	await programs.expectListed(copyName);
	// Offline mode never talks to the sync endpoint
	expect(api.requestedPaths("/api/sync")).toEqual([]);

	await app.goTo("Account");
	await account.register(user);
	expect((await api.waitFor("POST", "/api/auth/sign-up/email")).status).toBe(200);
	expect((await api.waitFor("POST", "/api/sync")).status).toBe(200);
	await account.expectWelcome(user.name);
	await expect(app.alertText()).toHaveCount(0);
	// Everything that was on the device went up: the edited copy among it
	expect(api.pushed().some((c) => c.type === "program" && c.data?.name === copyName)).toBe(true);

	// A second browser signs in and has the program
	const second = await newContext();
	try {
		const page2 = await second.newPage();
		watch(page2);
		const app2 = new App(page2);
		const account2 = new AccountPage(page2);
		const programs2 = new ProgramsPage(page2);

		await account2.goto();
		await account2.login(user);
		await app2.expectHeaderVisible();
		await app2.goTo("Programs");
		await programs2.expectOpen();
		await programs2.expectListed(copyName);
		await programs2.expectListed("Standard program");
	} finally {
		await second.close();
	}
});

// M4 step 10 (#96, Done when): the same account on two browsers shows the same program and entries, and an edit made
// on one reaches the other.
test("two browsers: the same program and entries after signing in, and an edit on B reaches A", async ({ page, newContext, watch }) => {
	const stamp = Date.now();
	const programName = `Pair ${stamp}`;
	const renamed = `Pair renamed ${stamp}`;

	const app = new App(page);
	const account = new AccountPage(page);
	const programs = new ProgramsPage(page);
	const editor = new ProgramEditor(page);
	const tracker = new TrackerPage(page);

	// Browser A: sign up, make a program the current one, log two entries
	const user = await account.signUp("Pair");
	await app.goTo("Programs");
	await programs.expectOpen();
	await programs.duplicate("Standard program");
	await programs.edit("Standard program (copy)");
	await editor.expectOpen();
	await editor.rename(programName);
	await editor.save();
	await editor.done();
	await programs.activate(programName);
	await programs.expectActivated(programName);
	await app.goTo("Tracker");
	await tracker.expectVisible();
	await tracker.addEntry({ field: "arms", level: "Hard" });
	await tracker.addEntry({ field: "chest", level: "Light" });
	await tracker.expectSync("synced");

	// Browser B: a second context signs in and reloads
	const second = await newContext();
	try {
		const pageB = await second.newPage();
		watch(pageB);
		const appB = new App(pageB);
		const accountB = new AccountPage(pageB);
		const programsB = new ProgramsPage(pageB);
		const editorB = new ProgramEditor(pageB);
		const trackerB = new TrackerPage(pageB);

		await accountB.goto();
		await accountB.login(user);
		await trackerB.expectVisible();
		await trackerB.expectSync("synced");
		await pageB.reload();
		await trackerB.expectVisible();

		// The same entries (the reload shows them from B's own database)...
		await trackerB.expectEntry("arms");
		await trackerB.expectEntry("chest");
		await trackerB.expectNoEntry("back");
		await expect(trackerB.activityCount()).toHaveCount(2);
		// ... and the same program, still the current one
		await appB.goTo("Programs");
		await programsB.expectOpen();
		await programsB.expectListed(programName);
		await programsB.expectListed("Standard program");
		await programsB.expectActivated(programName);

		// An edit on B: rename the program and log a third entry
		await programsB.edit(programName);
		await editorB.expectOpen();
		await editorB.rename(renamed);
		await editorB.save();
		await editorB.done();
		await appB.goTo("Tracker");
		await trackerB.expectVisible();
		await trackerB.addEntry({ field: "back", level: "Medium" });
		await trackerB.expectSync("synced");

		// A picks it up when the browser comes back online (the sync's trigger), without a reload
		await page.evaluate(() => globalThis.dispatchEvent(new Event("online")));
		await tracker.expectEntry("back");
		await expect(tracker.activityCount()).toHaveCount(3);
		await app.goTo("Programs");
		await programs.expectOpen();
		await programs.expectListed(renamed);
		await programs.expectListed(programName, 0);

		// and A keeps all of it after a reload
		await page.reload();
		await app.goTo("Tracker");
		await tracker.expectVisible();
		await expect(tracker.activityCount()).toHaveCount(3);
	} finally {
		await second.close();
	}
});
