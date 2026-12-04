import type { Request } from "express";
import jwt from "jsonwebtoken";

import { HttpError } from "./errors.ts";

/**
 * The signed-in user's id, from the `x-auth-token` JWT. Throws 401 when the token is missing or invalid.
 * Step 8 replaces this with Better Auth's session.
 */
export function sessionUserId(req: Request): string {
	const token = req.header("x-auth-token");
	if (!token) throw new HttpError(401, "unauthorized", "Missing auth token. Please sign in.");
	try {
		const decoded = jwt.verify(token, process.env.JWT_SECRET as string);
		if (typeof decoded === "string" || typeof decoded.userId !== "string") throw new Error("no userId");
		return decoded.userId;
	} catch {
		throw new HttpError(401, "unauthorized", "Invalid auth token");
	}
}
