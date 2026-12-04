// Settings read from the environment, validated at startup.

/**
 * Parses TRUST_PROXY_HOPS: how many reverse proxies sit in front of the app (Express's `trust proxy` as a hop count,
 * never `true`, which would trust a client-supplied X-Forwarded-For). Unset or empty means 1. Throws on anything but a
 * non-negative integer, so a typo stops the server at startup.
 */
export function parseTrustProxyHops(value: string | undefined): number {
	if (value === undefined || value === "") return 1;
	if (!/^\d+$/.test(String(value).trim())) {
		throw new Error(`TRUST_PROXY_HOPS must be a non-negative integer, got "${value}"`);
	}
	return Number(value);
}

/**
 * Parses APP_URL, the origin the app is served from: the only `Origin` route() accepts on unsafe methods (CSRF).
 * Returns `new URL(value).origin`. Throws, naming only the variable, when it is missing or not an http(s) URL, so the
 * server refuses to start without it.
 */
export function parseAppUrl(value: string | undefined): string {
	if (!value) throw new Error("APP_URL is required: the app's own URL, e.g. http://localhost:3000");
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		throw new Error("APP_URL must be an http(s) URL, e.g. http://localhost:3000");
	}
	if (url.protocol !== "http:" && url.protocol !== "https:") {
		throw new Error("APP_URL must be an http(s) URL, e.g. http://localhost:3000");
	}
	return url.origin;
}
