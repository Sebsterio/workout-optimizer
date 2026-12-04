// One error handler for the whole API. Every failure answers { error: { code, message } } with a message that is ours;
// stack traces, Mongoose and MongoDB messages stay in the log (with the request id) and never reach the client.

/** An error a route raises on purpose: the status, a snake_case code and a message that is safe to show. */
export class HttpError extends Error {
	constructor(status, code, message) {
		super(message);
		this.name = "HttpError";
		this.status = status;
		this.code = code;
	}
}

const INTERNAL = { status: 500, code: "internal", message: "Something went wrong" };

function describe(err) {
	if (err instanceof HttpError) return { status: err.status, code: err.code, message: err.message };
	// Mongoose: input that does not fit the schema or cannot be cast to its type.
	// The message names the failing fields (schema paths, ours), never the values or Mongoose's own text (ADR 0023).
	if (err?.name === "ValidationError" || err?.name === "CastError") {
		const paths = err.name === "ValidationError" ? Object.keys(err.errors ?? {}) : [err.path];
		const fields = paths.filter(Boolean).sort().join(", ");
		return { status: 400, code: "bad_request", message: fields ? `Invalid fields: ${fields}` : "Invalid request data" };
	}
	// MongoDB rejects an invalid $regex (code 51091): bad input, not a server fault (the regex itself is #34).
	if (err?.code === 51091) return { status: 400, code: "bad_request", message: "Invalid request data" };
	// express.json (body-parser): the errors it raises carry a `type`.
	if (err?.type === "entity.too.large") {
		return { status: 413, code: "payload_too_large", message: "Request body too large" };
	}
	if (typeof err?.type === "string" && err.status >= 400 && err.status < 500) {
		return { status: 400, code: "bad_request", message: "Invalid request body" };
	}
	return INTERNAL;
}

/** The unknown-route handler for /api: registered after the API routers. */
export function apiNotFound(_req, _res, next) {
	next(new HttpError(404, "not_found", "Not found"));
}

// Express recognises an error handler by its four parameters.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
	const { status, code, message } = describe(err);
	const log = req.log;
	if (log) {
		if (status >= 500) log.error({ err }, "request failed");
		else log.info({ status, code }, "request rejected");
	}
	if (res.headersSent) return req.socket.destroy();
	res.status(status).json({ error: { code, message } });
}
