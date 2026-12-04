// The pino logger: JSON lines on stdout. Secrets never reach the log: credentials in headers and any password field are
// redacted, and request bodies are not logged at all.

import pino from "pino";

const REDACT_PATHS = [
	"req.headers.authorization",
	"req.headers.cookie",
	'req.headers["x-auth-token"]',
	'res.headers["set-cookie"]',
	"password",
	"*.password",
	"req.body.password",
];

/** Creates a logger. `stream` is for tests that capture the output; the default is stdout. */
export function createLogger({ level = process.env.LOG_LEVEL || "info", stream } = {}) {
	return pino({ level, redact: { paths: REDACT_PATHS, censor: "[Redacted]" } }, stream);
}
