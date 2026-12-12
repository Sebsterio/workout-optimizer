// The pino logger: JSON lines on stdout. Secrets never reach the log: credentials in headers and any password field are
// redacted, and request bodies are not logged at all.
import pino, { type DestinationStream } from "pino";

const REDACT_PATHS = [
	"req.headers.authorization",
	"req.headers.cookie",
	'req.headers["x-auth-token"]',
	// A Referer can carry a token in its query string (e.g. a password-reset page, M6).
	"req.headers.referer",
	'res.headers["set-cookie"]',
	"password",
	"*.password",
	"req.body.password",
];

/**
 * pino-http's request serializer: the URL without its query string, and no `query`, so a token or password sent in a
 * query string (e.g. a reset link) never reaches the log.
 */
export function serializeRequest(req: { url?: string; [key: string]: unknown }) {
	return { ...req, url: req.url?.split("?")[0], query: undefined };
}

/** Creates a logger. `stream` is for tests that capture the output; the default is stdout. */
export function createLogger({
	level = process.env.LOG_LEVEL || "info",
	stream,
}: { level?: string; stream?: DestinationStream } = {}) {
	return pino({ level, redact: { paths: REDACT_PATHS, censor: "[Redacted]" } }, stream);
}
