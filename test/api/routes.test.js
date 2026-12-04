// Route inventory: the app's route table must match the endpoints these tests cover. When a route is added or removed,
// this test fails until the list below (and a test for the new route) is updated.
import { describe, expect, it } from "vitest";

import { listRoutes } from "./helpers.js";

// Every endpoint, with the test file that covers it.
const COVERED = [
	"GET /api/health", // health.test.js
	// Better Auth (auth*.test.js), on the paths the app uses only (server/auth.ts AUTH_PATHS)
	"ALL /api/auth/sign-up/email",
	"ALL /api/auth/sign-in/email",
	"ALL /api/auth/sign-out",
	"ALL /api/auth/get-session",
	"ALL /api/auth/delete-user",
	"POST /api/log/create", // log.test.js
	"POST /api/log/sync",
	"DELETE /api/log",
	"POST /api/log/entry",
	"POST /api/program/create", // program.test.js
	"POST /api/program/update",
	"POST /api/program/publish",
	"GET /api/programs/public", // programs.test.js
	"POST /api/programs/sync",
	"DELETE /api/programs/:id",
	"DELETE /api/programs",
	"POST /api/programs-list", // programs-list.test.js
	"PUT /api/programs-list",
	"POST /api/programs-list/sync",
	"DELETE /api/programs-list",
	"POST /api/sync", // sync.test.js (M4 step 9)
	"GET /api/library", // library.test.js
	"POST /api/library",
];

describe("route inventory", () => {
	it("has exactly the 19 covered contract endpoints and Better Auth's 5 paths", () => {
		const routes = listRoutes();
		expect(routes).toHaveLength(24);
		expect([...routes].sort()).toEqual([...COVERED].sort());
	});
});
