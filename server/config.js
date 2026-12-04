// Settings read from the environment, validated at startup.

/**
 * Parses TRUST_PROXY_HOPS: how many reverse proxies sit in front of the app (Express's `trust proxy` as a hop count,
 * never `true`, which would trust a client-supplied X-Forwarded-For). Unset or empty means 1. Throws on anything but a
 * non-negative integer, so a typo stops the server at startup.
 */
export function parseTrustProxyHops(value) {
	if (value === undefined || value === "") return 1;
	if (!/^\d+$/.test(String(value).trim())) {
		throw new Error(`TRUST_PROXY_HOPS must be a non-negative integer, got "${value}"`);
	}
	return Number(value);
}
