// The endpoint contract as route() enforces it (M4 step 7, ADR 0023): Origin check, session, validation, stripping,
// the route inventory and the dev/test response check. Each endpoint's own behaviour is in its test file.
import * as shared from "@workout-optimizer/shared";
import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { errorHandler } from "../../server/middleware/errors.ts";
import { AUTH_PATHS } from "../../server/auth.ts";
import { createRoute } from "../../server/route.ts";
import { ORIGIN, Program, api, authed, listRoutes, registerUser, useDatabase } from "./helpers.js";

useDatabase();

// The endpoints here are mounted on small apps that have no private route, so Better Auth is never asked for a session.
const NO_AUTH = () => {
	throw new Error("this endpoint needs no session");
};

const FORBIDDEN = { error: { code: "forbidden", message: "Cross-origin request refused" } };

describe("Origin check (CSRF)", () => {
	it("refuses an unsafe request without Origin: 403 forbidden", async () => {
		const res = await api().post("/api/log/create").unset("Origin").send({ entries: [] });
		expect(res.status).toBe(403);
		expect(res.body).toEqual(FORBIDDEN);
	});

	it("refuses an unsafe request from another origin", async () => {
		const res = await api().post("/api/log/create").set("Origin", "https://evil.example").send({ entries: [] });
		expect(res.status).toBe(403);
		expect(res.body).toEqual(FORBIDDEN);
	});

	it("refuses DELETE without Origin too", async () => {
		const user = await registerUser();
		const res = await authed("delete", "/api/log", user.token).unset("Origin");
		expect(res.status).toBe(403);
		expect(res.body).toEqual(FORBIDDEN);
	});

	it("answers a GET without Origin", async () => {
		const res = await api().get("/api/health").unset("Origin");
		expect(res.status).toBe(200);
	});

	it("runs before the session check: no session and a bad origin is 403, not 401", async () => {
		const res = await api().post("/api/log/sync").set("Origin", "https://evil.example").send({});
		expect(res.status).toBe(403);
		expect(res.body).toEqual(FORBIDDEN);
	});
});

describe("validation", () => {
	it("names the failing path and never the value that was sent", async () => {
		const user = await registerUser();
		const res = await authed("post", "/api/log/create", user.token).send({ dateModified: 5, entries: [{ dateStr: "d", content: "secret-content-value" }] });
		expect(res.status).toBe(400);
		expect(res.body).toEqual({ error: { code: "bad_request", message: "Invalid fields: dateModified", fields: ["dateModified"] } });
		expect(JSON.stringify(res.body)).not.toContain("secret-content-value");
	});

	it("does not echo a sent value that is invalid", async () => {
		const user = await registerUser();
		const res = await authed("post", "/api/log/create", user.token).send({ dateModified: "not-a-date-SENTINEL", entries: [] });
		expect(res.status).toBe(400);
		expect(res.body.error.fields).toEqual(["dateModified"]);
		expect(JSON.stringify(res.body)).not.toContain("SENTINEL");
	});

	it("names a nested path, e.g. entries.0.dateStr", async () => {
		const user = await registerUser();
		const res = await authed("post", "/api/log/create", user.token).send({ entries: [{ content: "c" }] });
		expect(res.status).toBe(400);
		expect(res.body).toEqual({
			error: { code: "bad_request", message: "Invalid fields: entries.0.dateStr", fields: ["entries.0.dateStr"] },
		});
	});

	it("names at most 20 fields", async () => {
		const user = await registerUser();
		const entries = Array.from({ length: 30 }, () => ({ content: "c" }));
		const res = await authed("post", "/api/log/create", user.token).send({ entries });
		expect(res.status).toBe(400);
		expect(res.body.error.fields).toHaveLength(20);
		expect(res.body.error.fields).toEqual([...res.body.error.fields].sort());
	});

	it("runs before the handler: nothing is stored for an invalid body", async () => {
		const user = await registerUser();
		const res = await authed("post", "/api/program/create", user.token).send({ id: "p1", name: "x" });
		expect(res.status).toBe(400);
		expect(await Program.countDocuments()).toBe(0);
	});

	it("names a failing param as params.id", async () => {
		const user = await registerUser();
		for (const id of ["a.b", "a$b"]) {
			const res = await authed("delete", `/api/programs/${id}`, user.token);
			expect(res.status).toBe(400);
			expect(res.body).toEqual({
				error: { code: "bad_request", message: "Invalid fields: params.id", fields: ["params.id"] },
			});
		}
	});

	it("names a non-object body as body", async () => {
		const user = await registerUser();
		const res = await authed("post", "/api/log/create", user.token).set("Content-Type", "application/json").send("[1]");
		expect(res.status).toBe(400);
		expect(res.body.error.fields).toEqual(["body"]);
	});
});

describe("unknown keys", () => {
	it("are stripped: program create stores none of them, and userId is the session's", async () => {
		const user = await registerUser();
		const other = await registerUser();
		const res = await authed("post", "/api/program/create", user.token).send({
			id: "p1",
			name: "Push",
			fields: "[]",
			isAdmin: true,
			isPublic: true,
			userId: other.id,
		});
		expect(res.status).toBe(201);
		const raw = await Program.findOne({ id: "p1" }).lean();
		expect(raw.userId).toBe(user.id);
		expect(raw.isAdmin).toBeUndefined();
		expect(raw.isPublic).toBeUndefined();
	});
});

describe("an endpoint without a body schema", () => {
	it("rejects a non-empty body: 400 fields [body]", async () => {
		const user = await registerUser();
		const res = await authed("delete", "/api/log", user.token).send({ x: 1 });
		expect(res.status).toBe(400);
		expect(res.body).toEqual({ error: { code: "bad_request", message: "Invalid fields: body", fields: ["body"] } });
	});

	it("accepts {} or no body", async () => {
		const user = await registerUser();
		// The handler answers 400 "Log does not exist" without a log, so create one before each delete.
		await authed("post", "/api/log/create", user.token).send({ entries: [] });
		expect((await authed("delete", "/api/log", user.token).send({})).status).toBe(200);
		await authed("post", "/api/log/create", user.token).send({ entries: [] });
		expect((await authed("delete", "/api/log", user.token)).status).toBe(200);
	});
});

describe('auth: "none"', () => {
	it("ignores a session cookie and the old token header: a bad one does not matter", async () => {
		const pub = await api()
			.get("/api/programs/public")
			.set("Cookie", "better-auth.session_token=forged.value")
			.set("x-auth-token", "not-a-jwt");
		expect(pub.status).toBe(200);
		expect(pub.body).toEqual([]);
	});

	it("ignores a valid session too: the answer is the same with and without it", async () => {
		const user = await registerUser();
		await Program.create({ id: "pub-1", name: "Open", fields: "[]", isPublic: true, author: "Guest" });
		await Program.create({ userId: user.id, id: "mine", name: "Mine", fields: "[]" });
		const anonymous = await api().get("/api/programs/public");
		const signedIn = await authed("get", "/api/programs/public", user.token);
		expect(signedIn.status).toBe(200);
		expect(signedIn.body).toEqual(anonymous.body);
		expect(signedIn.body).toHaveLength(1);
	});
});

describe("route inventory", () => {
	// `sync` is declared in shared/src/sync.ts, `listLibrary` and `publishToLibrary` in endpoints.ts (step 9); listing
	// `sync` through a Set holds whether or not endpoints.ts re-exports it.
	const endpoints = [...new Set([...Object.values(shared.endpoints), shared.sync])];

	it("mounts every endpoint of the contract at its method and path, and besides them only Better Auth's paths", () => {
		expect(endpoints.length).toBeGreaterThan(0);
		const mounted = listRoutes();
		for (const e of endpoints) expect(mounted).toContain(`${e.method} ${e.path}`);
		expect(mounted).toHaveLength(endpoints.length + AUTH_PATHS.length);
		for (const p of AUTH_PATHS) expect(mounted).toContain(`ALL /api/auth${p}`);
	});

	it("includes the step 9 endpoints: POST /api/sync, GET /api/library and POST /api/library", () => {
		const mounted = listRoutes();
		expect(shared.sync).toMatchObject({ method: "POST", path: "/api/sync", auth: "required" });
		expect(shared.endpoints.listLibrary).toMatchObject({ method: "GET", path: "/api/library", auth: "none" });
		expect(shared.endpoints.publishToLibrary).toMatchObject({ method: "POST", path: "/api/library", auth: "required" });
		for (const route of ["POST /api/sync", "GET /api/library", "POST /api/library"]) expect(mounted).toContain(route);
	});
});

describe("field paths never echo client-sent keys", () => {
	const withRecord = shared.endpoint({
		method: "POST",
		path: "/api/test-record",
		auth: "none",
		request: { body: z.strictObject({ p: z.record(z.string().regex(/^[a-z]{1,5}$/), z.number()) }) },
		response: { status: 200, body: null },
	});
	const app = express();
	app.use(express.json());
	createRoute(app, { appOrigin: ORIGIN, checkResponses: true, getAuth: NO_AUTH })(withRecord, () => undefined);
	app.use(errorHandler);

	it("a rejected record key is named `*`; a valid key with a bad value is named as is", async () => {
		const res = await request(app)
			.post("/api/test-record")
			.set("Origin", ORIGIN)
			.send({ p: { "SECRET-KEY": 1, xxxxx: "x" } });
		expect(res.status).toBe(400);
		expect(res.body.error.fields).toEqual(["p.*", "p.xxxxx"]);
		expect(res.text).not.toContain("SECRET");
	});

	it("a path segment longer than 40 characters is cut", async () => {
		const key = "abcde";
		const deep = shared.endpoint({
			method: "POST",
			path: "/api/test-long",
			auth: "none",
			request: { body: z.object({ m: z.record(z.string(), z.number()) }) },
			response: { status: 200, body: null },
		});
		const app2 = express();
		app2.use(express.json());
		createRoute(app2, { appOrigin: ORIGIN, checkResponses: true, getAuth: NO_AUTH })(deep, () => undefined);
		app2.use(errorHandler);
		const longKey = key + "Z".repeat(60);
		const res = await request(app2).post("/api/test-long").set("Origin", ORIGIN).send({ m: { [longKey]: "x" } });
		expect(res.status).toBe(400);
		expect(res.body.error.fields).toEqual([`m.${longKey.slice(0, 40)}…`]);
	});
});

describe("response check (development and tests)", () => {
	const bad = shared.endpoint({
		method: "GET",
		path: "/api/test-bad-response",
		auth: "none",
		request: {},
		response: { status: 200, body: z.object({ n: z.number() }) },
	});
	// The handler's answer breaks the contract on purpose.
	const handler = () => ({ n: "not a number SENTINEL" });
	const build = (checkResponses) => {
		const app = express();
		createRoute(app, { appOrigin: ORIGIN, checkResponses, getAuth: NO_AUTH })(bad, handler);
		app.use(errorHandler);
		return app;
	};

	it("answers 500 internal without details when the body does not match the contract", async () => {
		const res = await request(build(true)).get("/api/test-bad-response");
		expect(res.status).toBe(500);
		expect(res.body).toEqual({ error: { code: "internal", message: "Something went wrong" } });
		expect(res.text).not.toContain("SENTINEL");
	});

	it("with checkResponses: false the same handler answers 200", async () => {
		const res = await request(build(false)).get("/api/test-bad-response");
		expect(res.status).toBe(200);
		expect(res.body).toEqual({ n: "not a number SENTINEL" });
	});
});
