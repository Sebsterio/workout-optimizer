// Route inventory: the app's route table must match the endpoints these tests cover. When a route is added or removed,
// this test fails until the list below (and a test for the new route) is updated.
import { describe, expect, it } from "vitest";

import { app } from "./helpers.js";

// Every endpoint, with the test file that covers it.
const COVERED = [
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

// Express 4 internals: mounted routers are layers whose regexp encodes the mount path.
function mountPath(layer) {
	return layer.regexp.source
		.replace("\\/?(?=\\/|$)", "")
		.replace(/^\^/, "")
		.replace(/\\\//g, "/");
}

function listRoutes(expressApp) {
	const routes = [];
	for (const layer of expressApp._router.stack) {
		if (layer.name !== "router") continue;
		const base = mountPath(layer);
		for (const sub of layer.handle.stack) {
			if (!sub.route) continue;
			const path = sub.route.path === "/" ? base : base + sub.route.path;
			for (const method of Object.keys(sub.route.methods)) routes.push(`${method.toUpperCase()} ${path}`);
		}
	}
	return routes;
}

describe("route inventory", () => {
	it("has exactly the 19 covered API endpoints", () => {
		const routes = listRoutes(app);
		expect(routes).toHaveLength(19);
		expect([...routes].sort()).toEqual([...COVERED].sort());
	});
});
