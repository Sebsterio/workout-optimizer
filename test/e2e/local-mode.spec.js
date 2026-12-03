import { expect, test } from "@playwright/test";
import { AccountPage } from "./pages/account.js";
import { ApiLog } from "./pages/network.js";
import { TrackerPage } from "./pages/tracker.js";

test("offline: an entry survives a reload and no log request is made", async ({ page }) => {
	const api = new ApiLog(page);
	const account = new AccountPage(page);
	const tracker = new TrackerPage(page);

	await account.goto();
	await account.useOffline();
	await tracker.expectVisible();
	await tracker.expectSync("disabled");
	await tracker.expectNoEntry("arms");

	await tracker.addEntry({ field: "arms", level: "Medium" });
	await tracker.expectEntry("arms");
	await expect(tracker.activityCount()).toHaveCount(1);

	await page.reload();
	await tracker.expectVisible();
	await tracker.expectEntry("arms");
	await tracker.expectSync("disabled");

	expect(api.requestedPaths("/api/log")).toEqual([]);
});
