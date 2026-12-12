// The endpoint contract (ADR 0023): health and the public library. POST /api/sync is declared in sync.ts. Auth is
// Better Auth's own endpoints under /api/auth/* (ADR 0024), outside this contract. The old log, program, programs and
// programs-list endpoints were retired in M4 step 11.
//
// Request objects use z.object (unknown keys are stripped) or z.strictObject (unknown keys are a 400).
import { z } from "zod";

import { Uuid, endpoint } from "./contract.ts";
import { ProtocolData, PublicProtocol } from "./sync.ts";

export const health = endpoint({
	method: "GET",
	path: "/api/health",
	auth: "none",
	request: {},
	response: { status: 200, body: z.object({ status: z.literal("ok") }) },
});

// Public library (step 9) -------------------------------------------------------------------------------------------

/** The 20 newest, newest first. */
export const listLibrary = endpoint({
	method: "GET",
	path: "/api/library",
	auth: "none",
	request: {},
	response: { status: 200, body: z.array(PublicProtocol) },
});

/**
 * The published copy gets a new id (target ids are kept); the author is the session user's name. The server publishes
 * only the visible targets (P-31) and the sources as sent. A protocol with no visible target (P-31) or with a source
 * that disallows republishing (P-32) is refused (400).
 */
export const publishToLibrary = endpoint({
	method: "POST",
	path: "/api/library",
	auth: "required",
	request: {
		body: z.strictObject({
			protocol: ProtocolData.refine(
				(protocol) => protocol.sources.every((source) => source.allowRepublish),
				{
					message: "A source doesn't allow republishing",
					path: ["sources"],
				}
			).refine((protocol) => protocol.targets.some((target) => !target.hidden), {
				message: "A protocol with no visible target can't be published",
				path: ["targets"],
			}),
			allowRepublish: z.boolean(),
		}),
	},
	response: { status: 201, body: z.strictObject({ id: Uuid }) },
});
