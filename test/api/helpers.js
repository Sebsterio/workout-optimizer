// Shared helpers for the API characterization tests.
//
// This is the only file that knows how the app is built (server/app.ts exports an Express app). If M4 changes the
// server framework, change `api()` here and the tests stay as they are.
//
// The app and the tests both import Mongoose through the same module, so they share one Mongoose instance.
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, expect, inject, it } from "vitest";
import app from "../../server/app.ts";
import Log from "../../server/models/log.ts";
import Program from "../../server/models/program.ts";
import ProgramsList from "../../server/models/programs-list.ts";
import User from "../../server/models/user.ts";

export { app, jwt, Log, mongoose, Program, ProgramsList, User };

/** The app's origin (vitest.config.mjs sets APP_URL for the api project): the Origin every request sends. */
export const APP_URL = process.env.APP_URL ?? "";
export const ORIGIN = new URL(APP_URL).origin;

const METHODS = ["get", "post", "put", "patch", "delete", "head", "options"];

/**
 * A supertest object for the app. Every request carries `Origin: ORIGIN`, as a browser's does (the server refuses
 * unsafe methods without it). A test that needs another or no Origin can `.set("Origin", ...)` over it or `.unset("Origin")`.
 */
export const api = () => {
	const agent = request(app);
	return new Proxy(agent, {
		get(target, prop) {
			if (METHODS.includes(prop)) return (...args) => target[prop](...args).set("Origin", ORIGIN);
			return Reflect.get(target, prop);
		},
	});
};

/**
 * The app's routes as "METHOD /path" strings, for the route inventory (routes.test.js). Reads the Express 5 router's
 * internals: `app.router.stack` layers (route() mounts each route on the app itself), where a mounted router, if there is one, keeps its mount path in `layer.rawPath`.
 */
export function listRoutes() {
	const routes = [];
	const add = (route, base) => {
		const path = route.path === "/" ? base : base + route.path;
		for (const method of Object.keys(route.methods)) routes.push(`${method.toUpperCase()} ${path}`);
	};
	for (const layer of app.router.stack) {
		if (layer.route) add(layer.route, "");
		else if (layer.handle?.stack) {
			for (const sub of layer.handle.stack) if (sub.route) add(sub.route, layer.rawPath);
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
		expect(res.body).toEqual({ error: { code: "unauthorized", message: "Missing auth token. Please sign in." } });
	});
	it("with a bad token: 401 Invalid auth token", async () => {
		const res = await authed(method, path, "not-a-jwt").send({});
		expect(res.status).toBe(401);
		expect(res.body).toEqual({ error: { code: "unauthorized", message: "Invalid auth token" } });
	});
}
