// Smoke test for a running API: sign up, sign in (Better Auth, cookie session), create a log, add an entry, check that
// sync returns it and that the session is read back. Cleans up afterwards by deleting the account with its password
// (the server removes the log with it). Plain Node (global fetch), no dependencies.
//
// Usage: start the server (`npm run dev` or `npm start`), then run `node scripts/smoke.mjs`.
// Set BASE_URL to test another server (default http://localhost:5000).

const BASE_URL = (process.env.BASE_URL || "http://localhost:5000").replace(/\/$/, "");
// Unsafe methods need an Origin equal to the server's APP_URL (CSRF check); a browser sends it, fetch doesn't.
const ORIGIN = process.env.APP_URL || "http://localhost:3000";
// Better Auth limits sign-up and sign-in per client IP (3 per 10 s). The server trusts one proxy hop and reads the IP
// from X-Forwarded-For, so every run announces its own made-up address and repeated runs don't trip the limit.
const CLIENT_IP = `10.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}.${1 + Math.floor(Math.random() * 254)}`;
const stamp = Date.now();
const user = {
	name: "Smoke Test",
	email: `smoke-${stamp}@example.test`,
	password: `smoke-${stamp}-pw`,
};
const entry = { dateStr: "2026-01-01", content: JSON.stringify({ smoke: stamp }) };

// The session cookie ("name=value"), kept from the last response that set one and sent on every request.
let cookie = null;
let signedUp = false;

// expected: one status code or an array of allowed codes.
async function call(method, path, body, expected) {
	const headers = { "Content-Type": "application/json", Origin: ORIGIN, "X-Forwarded-For": CLIENT_IP };
	if (cookie) headers.Cookie = cookie;
	const res = await fetch(BASE_URL + path, {
		method,
		headers,
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	const setCookies = res.headers.getSetCookie();
	if (setCookies.length) cookie = setCookies.map((c) => c.split(";")[0]).join("; ");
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
	// Without a session (sign-up failed or was refused) there is nothing to remove; with one, even a failed sign-in
	// leaves the sign-up's cookie, so the user is removed in both cases.
	if (!signedUp || !cookie) return;
	try {
		await call("POST", "/api/auth/delete-user", { password: user.password }, 200);
		console.log("ok   cleanup (account deleted with its log)");
	} catch (e) {
		console.error(`WARN cleanup failed, remove ${user.email} by hand: ${e.message}`);
	}
}

let failed = false;
try {
	// Reachability only.
	await step("GET /api/programs/public", () => call("GET", "/api/programs/public", undefined, 200));

	await step("sign up", () => call("POST", "/api/auth/sign-up/email", user, 200));
	signedUp = true;
	if (!cookie) throw new Error("sign up: no session cookie set");

	cookie = null;
	await step("sign in", () =>
		call("POST", "/api/auth/sign-in/email", { email: user.email, password: user.password }, 200)
	);
	if (!cookie) throw new Error("sign in: no session cookie set");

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

	const session = await step("get session", () => call("GET", "/api/auth/get-session", undefined, 200));
	if (session?.user?.email !== user.email)
		throw new Error(`get session: expected ${user.email}, got ${session?.user?.email}`);
} catch (e) {
	failed = true;
	console.error(`FAIL ${e.message}`);
} finally {
	await cleanup();
}

console.log(failed ? "SMOKE FAILED" : "SMOKE PASSED");
process.exit(failed ? 1 : 0);
