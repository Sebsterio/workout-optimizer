// Better Auth (ADR 0024): email and password, cookie sessions stored in MongoDB, rate limits stored in MongoDB, and
// account deletion that clears our own collections first. Everything auth-specific lives in this module, so swapping
// the library later stays local.
//
// Better Auth answers everything under /api/auth/* itself (its endpoints are outside the shared contract). Our own
// endpoints read the session through sessionUser().

import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { fromNodeHeaders } from "better-auth/node";
import type { Request } from "express";
import mongoose from "mongoose";
import type { Logger } from "pino";

import { HttpError } from "./middleware/errors.ts";
import Log from "./models/log.ts";
import Program from "./models/program.ts";
import ProgramsList from "./models/programs-list.ts";

/**
 * The request header Better Auth reads the client IP from (rate limits, session tracking). app.ts writes it from
 * Express's req.ip (TRUST_PROXY_HOPS) on every request, overwriting whatever the client sent, so a client can't pick
 * its own IP by sending this header or X-Forwarded-For.
 */
export const CLIENT_IP_HEADER = "x-workout-optimizer-client-ip";

export interface AuthOptions {
	/** The app's own origin: Better Auth's base URL and its only trusted origin. */
	appOrigin: string;
	/** BETTER_AUTH_SECRET: signs the session cookie. */
	secret: string;
	/** The app's pino logger: Better Auth's own messages go there instead of stderr. */
	logger: Logger;
}

/** Deletes everything our own collections hold for a user, in one transaction (#39). Better Auth then deletes its own. */
export async function deleteUserData(userId: string): Promise<void> {
	await mongoose.connection.transaction(async (session) => {
		await Log.deleteMany({ userId }, { session });
		await Program.deleteMany({ userId }, { session });
		await ProgramsList.deleteMany({ userId }, { session });
	});
}

function buildAuth({ appOrigin, secret, logger }: AuthOptions) {
	const db = mongoose.connection.db;
	if (!db) throw new HttpError(503, "unavailable", "Database unavailable");

	return betterAuth({
		appName: "Workout Optimizer",
		baseURL: appOrigin,
		basePath: "/api/auth",
		secret,
		trustedOrigins: [appOrigin],
		// The same driver and connection as Mongoose; the client enables Better Auth's transactions.
		database: mongodbAdapter(db, { client: mongoose.connection.getClient() }),
		emailAndPassword: { enabled: true },
		// Session durations: Better Auth's defaults (7 days, refreshed once a day while in use), recorded in ADR 0024.
		user: {
			deleteUser: {
				enabled: true,
				beforeDelete: async (user) => deleteUserData(user.id),
			},
		},
		rateLimit: {
			// On in every environment (Better Auth's default is production only), so the tests see the real limits.
			enabled: true,
			// In MongoDB, so the limits hold across instances and restarts (ADR 0024).
			storage: "database",
		},
		advanced: {
			ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
			// Explicit, so the origin check (trustedOrigins) runs in every environment: Better Auth skips it by default when
			// NODE_ENV is "test" or TEST is set, which Vitest does.
			disableOriginCheck: false,
			// Secure exactly when the app is served over https (not by NODE_ENV: e2e runs production on http).
			useSecureCookies: appOrigin.startsWith("https:"),
		},
		hooks: {
			// Deleting an account always asks for the password (ADR 0024). Better Auth would otherwise accept a fresh
			// session alone.
			before: createAuthMiddleware(async (ctx) => {
				if (ctx.path !== "/delete-user") return;
				const password: unknown = ctx.body?.password;
				if (typeof password !== "string" || password.length === 0) {
					throw new APIError("BAD_REQUEST", { message: "Password is required to delete the account" });
				}
			}),
		},
		telemetry: { enabled: false },
		// Through pino (JSON lines, redaction) at the same levels. Messages only: arguments can hold request data.
		logger: {
			level: "warn",
			log: (level, message) => logger[level]({ component: "better-auth" }, message),
		},
	});
}

export type Auth = ReturnType<typeof buildAuth>;

/**
 * Better Auth for an app. It is built on first use, because it needs Mongoose's connection, and the app is built
 * before server.ts (or a test) connects.
 */
export function createAuthProvider(options: AuthOptions): () => Auth {
	let auth: Auth | undefined;
	return () => (auth ??= buildAuth(options));
}

export interface SessionUser {
	id: string;
	name: string;
}

/** The signed-in user from the session cookie. Throws 401 without a valid session. */
export async function sessionUser(getAuth: () => Auth, req: Request): Promise<SessionUser> {
	const session = await getAuth().api.getSession({ headers: fromNodeHeaders(req.headers) });
	if (!session) throw new HttpError(401, "unauthorized", "Not signed in");
	return { id: session.user.id, name: session.user.name };
}
