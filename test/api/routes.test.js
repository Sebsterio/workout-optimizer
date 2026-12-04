// Route inventory: the app's route table must match the endpoints these tests cover. When a route is added or removed,
// this test fails until the list below (and a test for the new route) is updated.
import { describe, expect, it } from "vitest";

import { listRoutes } from "./helpers.js";

// Every endpoint, with the test file that covers it.
const COVERED = [
	"GET /api/health", // health.test.js
	"GET /api/auth", // auth.test.js
	"POST /api/auth/register",
	"POST /api/auth/login",
	"POST /api/auth/delete",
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
];

describe("route inventory", () => {
	it("has exactly the 20 covered API endpoints, which are the contract's", () => {
		const routes = listRoutes();
		expect(routes).toHaveLength(20);
		expect([...routes].sort()).toEqual([...COVERED].sort());
	});
});
