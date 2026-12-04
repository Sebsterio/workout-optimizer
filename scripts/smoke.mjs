// Smoke test for a running API: register, log in, create a log, add an entry, then check that sync returns it.
// Cleans up the test user and log afterwards. Plain Node (global fetch), no dependencies.
//
// Usage: start the server (`npm run dev` or `npm start`), then run `node scripts/smoke.mjs`.
// Set BASE_URL to test another server (default http://localhost:5000).

const BASE_URL = (process.env.BASE_URL || "http://localhost:5000").replace(/\/$/, "");
// Unsafe methods need an Origin equal to the server's APP_URL (CSRF check); a browser sends it, fetch doesn't.
const ORIGIN = process.env.APP_URL || "http://localhost:3000";
const stamp = Date.now();
const user = {
	name: "Smoke Test",
	email: `smoke-${stamp}@example.test`,
	password: `smoke-${stamp}-pw`,
};
const entry = { dateStr: "2026-01-01", content: JSON.stringify({ smoke: stamp }) };

let token = null; // sent as x-auth-token when set
let registeredToken = null;

// expected: one status code or an array of allowed codes.
async function call(method, path, body, expected) {
	const headers = { "Content-Type": "application/json", Origin: ORIGIN };
	if (token) headers["x-auth-token"] = token;
	const res = await fetch(BASE_URL + path, {
		method,
		headers,
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	const text = await res.text();
	const allowed = [].concat(expected);
	if (!allowed.includes(res.status)) {
		throw new Error(`${method} ${path}: expected ${allowed.join(" or ")}, got ${res.status} ${text.slice(0, 200)}`);
	}
	return text ? JSON.parse(text) : null;
}

async function step(name, fn) {
	const result = await fn();
	console.log(`ok   ${name}`);
	return result;
}

async function cleanup() {
	// Fall back to the register token, so the user is removed even when login failed.
	token = token || registeredToken;
	if (!token) return;
	try {
		// 400 means "Log does not exist": nothing to remove.
		await call("DELETE", "/api/log", undefined, [200, 400]);
		await call("POST", "/api/auth/delete", { password: user.password }, 200);
		console.log("ok   cleanup (log and user deleted)");
	} catch (e) {
		console.error(`WARN cleanup failed, remove ${user.email} by hand: ${e.message}`);
	}
}

let failed = false;
try {
	// Reachability only.
	await step("GET /api/programs/public", () => call("GET", "/api/programs/public", undefined, 200));

	const registered = await step("register", () => call("POST", "/api/auth/register", user, 200));
	if (!registered?.token) throw new Error("register: no token in response");
	registeredToken = registered.token;

	const loggedIn = await step("login", () =>
		call("POST", "/api/auth/login", { email: user.email, password: user.password }, 200)
	);
	if (!loggedIn?.token) throw new Error("login: no token in response");
	token = loggedIn.token;

	const me = await step("get user", () => call("GET", "/api/auth", undefined, 200));
	if (me?.name !== user.name) throw new Error(`get user: expected name "${user.name}", got "${me?.name}"`);

	await step("create log", () =>
		call("POST", "/api/log/create", { dateModified: new Date().toISOString(), PTs: [], entries: [] }, 201)
	);

	await step("add entry", () =>
		call("POST", "/api/log/entry", { ...entry, dateModified: new Date().toISOString() }, 200)
	);

	const log = await step("sync", () => call("POST", "/api/log/sync", {}, 200));
	const found = log?.entries?.find((e) => e.dateStr === entry.dateStr);
	if (!found) throw new Error("sync: entry not in the returned log");
	if (found.content !== entry.content) throw new Error("sync: entry content differs");
	console.log("ok   sync returned the entry");
} catch (e) {
	failed = true;
	console.error(`FAIL ${e.message}`);
} finally {
	await cleanup();
}

console.log(failed ? "SMOKE FAILED" : "SMOKE PASSED");
process.exit(failed ? 1 : 0);
