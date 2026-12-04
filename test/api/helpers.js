// Shared helpers for the API characterization tests.
//
// This is the only file that knows how the app is built (server/app.ts exports an Express app). If M4 changes the
// server framework, change `api()` here and the tests stay as they are.
//
// The app and the tests both import Mongoose through the same module, so they share one Mongoose instance.
import { METHODS as HTTP_METHODS } from "node:http";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, expect, inject, it } from "vitest";
import app from "../../server/app.ts";
import Log from "../../server/models/log.ts";
import Program from "../../server/models/program.ts";
import ProgramsList from "../../server/models/programs-list.ts";

export { app, Log, mongoose, Program, ProgramsList };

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
		// A route mounted on several paths at once (Better Auth's) lists each of them.
		for (const one of [route.path].flat()) {
			const path = one === "/" ? base : base + one;
			const methods = Object.keys(route.methods);
			// app.all() (Better Auth's mount) registers every HTTP method: list it as one "ALL" entry.
			if (methods.length >= HTTP_METHODS.length) routes.push(`ALL ${path}`);
			else for (const method of methods) routes.push(`${method.toUpperCase()} ${path}`);
		}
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
let ipCount = 0;

/**
 * A client IP no other request in this run has used. Better Auth rate limits sign-up and sign-in per client IP (3 per
 * 10 s), and the app reads the IP from the last X-Forwarded-For hop (it trusts 1 proxy hop by default), so a test gives
 * each registration, or each rate-limit scenario, its own.
 */
export function uniqueIp() {
	ipCount += 1;
	return `10.${(ipCount >> 16) & 255}.${(ipCount >> 8) & 255}.${ipCount & 255}`;
}

/**
 * The cookies a response sets, as a `Cookie` request header value ("name=value; name2=value2"). Expired cookies
 * (Max-Age=0, what sign-out sends) are left out.
 */
/**
 * The Cookie header a browser would send after this response: one value per name, the last Set-Cookie wins, and
 * Max-Age=0 removes it. Better Auth runs sign-up in a MongoDB transaction that the driver retries on a transient error
 * (a lock timeout under load), so a sign-up's answer can set the session cookie twice: first for the attempt that was
 * rolled back, then for the one that committed (#126).
 */
export function cookieHeader(res) {
	const jar = new Map();
	for (const c of res.headers["set-cookie"] ?? []) {
		const [pair] = c.split(";");
		const name = pair.slice(0, pair.indexOf("="));
		if (/Max-Age=0(;|$)/i.test(c)) jar.delete(name);
		else jar.set(name, pair);
	}
	return [...jar.values()].join("; ");
}

/**
 * Registers a new user through Better Auth (POST /api/auth/sign-up/email) and returns
 * `{ id, name, email, password, token }`, where `token` is the session cookie to send as the `Cookie` header (what
 * `authed` does).
 */
export async function registerUser(overrides = {}) {
	userCount += 1;
	const user = {
		name: `User ${userCount}`,
		email: `user${userCount}-${Date.now()}@example.test`,
		password: `password-${userCount}`,
		...overrides,
	};
	const res = await api().post("/api/auth/sign-up/email").set("X-Forwarded-For", uniqueIp()).send(user);
	if (res.status !== 200) throw new Error(`registerUser: ${res.status} ${JSON.stringify(res.body)}`);
	return { ...user, id: res.body.user.id, token: cookieHeader(res) };
}

/** The GitHub URL of an issue, for expected-fail tests. */
export const issue = (n) => `https://github.com/Sebsterio/workout-optimizer/issues/${n}`;

/** A request carrying the session cookie `token`, e.g. `authed("post", "/api/log/sync", user.token).send({})`. */
export const authed = (method, path, token) => api()[method](path).set("Cookie", token);

/** Registers the two session cases (no cookie, forged cookie) for a private endpoint. Call inside its `describe`. */
export function authGuardTests(method, path) {
	it("without a session cookie: 401 Not signed in", async () => {
		const res = await api()[method](path).send({});
		expect(res.status).toBe(401);
		expect(res.body).toEqual({ error: { code: "unauthorized", message: "Not signed in" } });
	});
	it("with a forged session cookie: 401 Not signed in", async () => {
		const res = await authed(method, path, "better-auth.session_token=forged.value").send({});
		expect(res.status).toBe(401);
		expect(res.body).toEqual({ error: { code: "unauthorized", message: "Not signed in" } });
	});
}
