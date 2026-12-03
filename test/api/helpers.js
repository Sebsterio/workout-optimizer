// Shared helpers for the API characterization tests.
//
// This is the only file that knows how the app is built (server/app.js exports an Express app). If M4 changes the
// server framework, change `api()` here and the tests stay as they are.
//
// The app and Mongoose are loaded with Node's own require, so the app and the tests share one Mongoose instance.
import { createRequire } from "node:module";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, expect, inject, it } from "vitest";

const require = createRequire(import.meta.url);

export const mongoose = require("mongoose");
export const app = require("../../server/app.js");
export const User = require("../../server/models/user.js");
export const Log = require("../../server/models/log.js");
export const Program = require("../../server/models/program.js");
export const ProgramsList = require("../../server/models/programs-list.js");

export const jwt = require("jsonwebtoken");

/** A supertest agent for the app. */
export const api = () => request(app);

/** The app's routes as "METHOD /path" strings, for the route inventory (routes.test.js). Reads Express 4 internals. */
export function listRoutes() {
	// A mounted router is a layer whose regexp encodes the mount path, e.g. /^\/api\/log\/?(?=\/|$)/i.
	const mountPath = (layer) =>
		layer.regexp.source
			.replace("\\/?(?=\\/|$)", "")
			.replace(/^\^/, "")
			.replace(/\\\//g, "/");
	const routes = [];
	for (const layer of app._router.stack) {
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

/**
 * Connects Mongoose to a database of its own for this test file, and empties every collection before each test.
 * Call once at the top level of a test file.
 */
export function useDatabase() {
	beforeAll(async () => {
		const dbName = `api-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
		await mongoose.connect(inject("mongoUri"), { dbName });
	});
	beforeEach(async () => {
		const collections = await mongoose.connection.db.collections();
		await Promise.all(collections.map((c) => c.deleteMany({})));
	});
	afterAll(async () => {
		await mongoose.connection.dropDatabase();
		await mongoose.disconnect();
	});
}

let userCount = 0;

/** Registers a new user through the API and returns `{ token, id, name, email, password }`. */
export async function registerUser(overrides = {}) {
	userCount += 1;
	const user = {
		name: `User ${userCount}`,
		email: `user${userCount}-${Date.now()}@example.test`,
		password: `pw-${userCount}`,
		...overrides,
	};
	const res = await api().post("/api/auth/register").send(user);
	if (res.status !== 200) throw new Error(`registerUser: ${res.status} ${JSON.stringify(res.body)}`);
	return { ...user, ...res.body };
}

/** The GitHub URL of an issue, for expected-fail tests. */
export const issue = (n) => `https://github.com/Sebsterio/workout-optimizer/issues/${n}`;

/** A request with the `x-auth-token` header set, e.g. `authed("post", "/api/log/sync", token).send({})`. */
export const authed = (method, path, token) => api()[method](path).set("x-auth-token", token);

/** Registers the two auth middleware cases (no token, bad token) for a private endpoint. Call inside its `describe`. */
export function authGuardTests(method, path) {
	it("without a token: 401 Missing auth token", async () => {
		const res = await api()[method](path).send({});
		expect(res.status).toBe(401);
		expect(res.body).toEqual({ msg: "Missing auth token. Please sign in." });
	});
	it("with a bad token: 401 Invalid auth token", async () => {
		const res = await authed(method, path, "not-a-jwt").send({});
		expect(res.status).toBe(401);
		expect(res.body).toEqual({ msg: "Invalid auth token" });
	});
}
