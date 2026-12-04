// #38: an unhandled rejection in a route handler takes the whole server down. This needs the real server/server.js in a child
// process, because the same rejection inside the test process would fail the Vitest run.
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, inject, it } from "vitest";

const root = fileURLToPath(new URL("../../", import.meta.url));

function freePort() {
	return new Promise((resolve, reject) => {
		const server = createServer();
		server.once("error", reject);
		server.listen(0, "127.0.0.1", () => {
			const { port } = server.address();
			server.close(() => resolve(port));
		});
	});
}

let child;
afterEach(() => {
	if (child && child.exitCode === null) child.kill();
	child = undefined;
});

/** Starts `node server/server.js` against its own database and resolves once it has listened and connected. */
async function startServer() {
	const port = await freePort();
	// The URI carries the replica set name as a query (mongodb://host:port/?replicaSet=...); put the database in the path.
	const mongoUri = inject("mongoUri").replace(/\/?(\?|$)/, "/crash-test$1");
	let output = "";
	child = spawn(process.execPath, ["server/server.js"], {
		cwd: root,
		env: { ...process.env, MONGO_URI: mongoUri, PORT: String(port), JWT_SECRET: "test-jwt-secret", NODE_ENV: "test" },
		stdio: ["ignore", "pipe", "pipe"],
	});
	const exited = new Promise((resolve) => child.once("exit", (code, signal) => resolve({ code, signal })));
	child.stdout.on("data", (d) => (output += d));
	child.stderr.on("data", (d) => (output += d));

	const ready = new Promise((resolve, reject) => {
		const timer = setTimeout(() => reject(new Error(`server did not start. Output:\n${output}`)), 30_000);
		const check = setInterval(() => {
			if (output.includes("Server started") && output.includes("MongoDB Connected...")) {
				clearTimeout(timer);
				clearInterval(check);
				resolve();
			}
		}, 50);
		exited.then(() => {
			clearTimeout(timer);
			clearInterval(check);
			reject(new Error(`server exited early. Output:\n${output}`));
		});
	});
	await ready;
	return { base: `http://127.0.0.1:${port}`, exited };
}

/** Registers a user and sends the request that crashes the server: a program with no name or fields. */
async function sendBadProgram(base) {
	const email = `crash-${Date.now()}@example.test`;
	const reg = await fetch(`${base}/api/auth/register`, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ name: "Crash", email, password: "pw" }),
	});
	expect(reg.status).toBe(200);
	const { token } = await reg.json();
	return fetch(`${base}/api/program/create`, {
		method: "POST",
		headers: { "content-type": "application/json", "x-auth-token": token },
		body: JSON.stringify({}),
		signal: AbortSignal.timeout(10_000),
	});
}

describe("POST /api/program/create without name and fields", () => {
	it("crashes the server process with a non-zero exit code", async () => {
		const { base, exited } = await startServer();
		// The request is never answered; the socket closes when the process dies.
		await sendBadProgram(base).catch(() => {});
		const result = await Promise.race([exited, new Promise((r) => setTimeout(() => r("still running"), 10_000))]);
		expect(result).not.toBe("still running");
		expect(result.code).not.toBe(0);
		expect(result.code).not.toBeNull();
	}, 60_000);

	// https://github.com/Sebsterio/workout-optimizer/issues/38
	it.fails("#38: answers 4xx/5xx and the server stays up", async () => {
		const { base } = await startServer();
		const res = await sendBadProgram(base);
		expect(res.status).toBeGreaterThanOrEqual(400);
		expect(res.status).toBeLessThan(600);
		const after = await fetch(`${base}/api/programs/public`, { signal: AbortSignal.timeout(5_000) });
		expect(after.status).toBe(404);
	}, 60_000);
});
