/**
 * The Cookie header a browser would send after this response: one value per name, the last Set-Cookie wins, and
 * Max-Age=0 removes it. Better Auth runs sign-up in a MongoDB transaction that the driver retries on a transient error
 * (a lock timeout under load), so a sign-up's answer can set the session cookie twice: first for the attempt that was
 * rolled back, then for the one that committed (#126). Takes a supertest response or a fetch Response.
 */
export function cookieHeader(res) {
	const setCookies =
		typeof res.headers.getSetCookie === "function"
			? res.headers.getSetCookie()
			: (res.headers["set-cookie"] ?? []);
	const jar = new Map();
	for (const c of setCookies) {
		const [pair] = c.split(";");
		const name = pair.slice(0, pair.indexOf("="));
		if (/Max-Age=0(;|$)/i.test(c)) jar.delete(name);
		else jar.set(name, pair);
	}
	return [...jar.values()].join("; ");
}
