// #38: a failing route handler used to take the whole server down. This runs the real server/server.ts in a child process,
// the way production does.
import { describe, expect, it } from "vitest";

import { startServer, useChildServer } from "./child-server.js";

useChildServer();

/** Signs up through Better Auth and sends the request that used to crash the server: a program with no name or fields. */
async function sendBadProgram(base) {
	const email = `crash-${Date.now()}@example.test`;
	const reg = await fetch(`${base}/api/auth/sign-up/email`, {
		method: "POST",
		headers: { "content-type": "application/json", origin: process.env.APP_URL },
		body: JSON.stringify({ name: "Crash", email, password: "password-crash" }),
	});
	expect(reg.status).toBe(200);
	const cookie = reg.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
	return fetch(`${base}/api/program/create`, {
		method: "POST",
		headers: { "content-type": "application/json", origin: process.env.APP_URL, cookie },
		body: JSON.stringify({}),
		signal: AbortSignal.timeout(10_000),
	});
}

describe("POST /api/program/create without name and fields", () => {
	// https://github.com/Sebsterio/workout-optimizer/issues/38 (fixed in M4 step 6; this used to crash the process)
	it("#38: answers a JSON 400 without internals and the server stays up", async () => {
		// A failure to start the server throws here and fails the test.
		const { base, exited } = await startServer({ database: "crash-test" });
		const res = await sendBadProgram(base);
		expect(res.status).toBe(400);
		const body = await res.json();
		expect(body).toEqual({
			error: { code: "bad_request", message: "Invalid fields: fields, id, name", fields: ["fields", "id", "name"] },
		});
		const after = await fetch(`${base}/api/programs/public`, { signal: AbortSignal.timeout(5_000) });
		expect(after.status).toBe(200);
		expect(await after.json()).toEqual([]);
		expect(await Promise.race([exited, new Promise((r) => setTimeout(() => r("running"), 200))])).toBe("running");
	}, 60_000);
});
