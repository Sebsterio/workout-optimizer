// Builds the Express app. Importing this file has no side effects beyond Mongoose's strictQuery setting: it doesn't
// load .env, connect to MongoDB or listen. server/server.js does those, and tests import the app directly.
//
// Order matters: logging, security headers and body parsing first, then the API routers, the JSON 404 for unknown
// /api paths, the SPA fallback (production), and the one error handler last.

import { randomUUID } from "node:crypto";
import path from "node:path";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import compression from "compression";
import pinoHttp from "pino-http";

import { parseTrustProxyHops } from "./config.js";
import { createLogger, serializeRequest } from "./logger.js";
import { apiNotFound, errorHandler } from "./middleware/errors.js";
import authRoutes from "./routes/api/auth.js";
import healthRoutes from "./routes/api/health.js";
import logRoutes from "./routes/api/log.js";
import programRoutes from "./routes/api/program.js";
import programsRoutes from "./routes/api/programs.js";
import ProgramsListRoutes from "./routes/api/programs-list.js";

// Request bodies are JSON. Step 7 revisits the limit with sync batching.
export const JSON_BODY_LIMIT = "100kb";

// The CSP for the SPA: everything from this origin, plus Google Fonts (the stylesheet and the font files). Vite inlines
// small assets as data: URIs. upgrade-insecure-requests is off: it would break plain-http localhost runs, and the
// production deployment terminates TLS at the proxy.
export const CSP_DIRECTIVES = {
	defaultSrc: ["'self'"],
	scriptSrc: ["'self'"],
	styleSrc: ["'self'", "https://fonts.googleapis.com"],
	fontSrc: ["'self'", "https://fonts.gstatic.com"],
	imgSrc: ["'self'", "data:"],
	connectSrc: ["'self'"],
	frameAncestors: ["'none'"],
	objectSrc: ["'none'"],
	upgradeInsecureRequests: null,
};

// Keep Mongoose 5's loose query filtering: filter fields not in the schema are kept, not stripped. ADR 0021 tightens
// the schemas (strict: "throw") when the data model is rebuilt in step 9.
mongoose.set("strictQuery", false);

/**
 * Builds the app. The options are for tests: `logger` to capture log output, `trustProxyHops` to override
 * TRUST_PROXY_HOPS, and `routes(app)` to mount extra routes ahead of the 404 and error handlers.
 */
export function createApp({
	logger = createLogger(),
	trustProxyHops = parseTrustProxyHops(process.env.TRUST_PROXY_HOPS),
	routes,
} = {}) {
	const app = express();

	// A hop count, never `true`: with `true` a client could pick its own req.ip through X-Forwarded-For.
	app.set("trust proxy", trustProxyHops);

	// -------------- Middleware -------------

	app.use(
		pinoHttp({
			logger,
			genReqId: () => randomUUID(),
			serializers: { req: serializeRequest },
			// A server fault at error level, everything else (4xx included) at info.
			customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? "error" : "info"),
		})
	);
	app.use(helmet({ contentSecurityPolicy: { directives: CSP_DIRECTIVES } }));
	// No CORS middleware: the client is served from the same origin (the Vite dev server proxies /api).
	app.use(express.json({ limit: JSON_BODY_LIMIT }));

	if (process.env.NODE_ENV === "production") {
		app.use(compression());
	}

	// --------------- Routing ---------------

	app.use("/api/health", healthRoutes);
	app.use("/api/auth", authRoutes);
	app.use("/api/log", logRoutes);
	app.use("/api/program", programRoutes);
	app.use("/api/programs", programsRoutes);
	app.use("/api/programs-list", ProgramsListRoutes);
	routes?.(app);
	app.use("/api", apiNotFound);

	// Serve static assets in production
	if (process.env.NODE_ENV === "production") {
		const dist = path.join(import.meta.dirname, "..", "client", "dist");
		app.use(express.static(dist));
		app.get("/{*splat}", (_req, res, next) => {
			// A missing build is a server fault (500, logged at error level), not the 404 sendFile's ENOENT would give.
			res.sendFile(path.join(dist, "index.html"), (err) => {
				if (err) next(new Error(`Cannot serve the client build: ${err.message}`));
			});
		});
	}

	app.use(errorHandler);

	return app;
}

export default createApp();
