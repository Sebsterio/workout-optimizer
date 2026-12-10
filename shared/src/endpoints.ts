// The endpoint contract (ADR 0023): health and the public library. POST /api/sync is declared in sync.ts. Auth is
// Better Auth's own endpoints under /api/auth/* (ADR 0024), outside this contract. The old log, protocol, protocols and
// protocols-list endpoints were retired in M4 step 11.
//
// Request objects use z.object (unknown keys are stripped) or z.strictObject (unknown keys are a 400).

import { z } from "zod";

import { endpoint, Uuid } from "./contract.ts";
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

/** The published copy gets a new id (target ids are kept); the author is the session user's name. */
export const publishToLibrary = endpoint({
	method: "POST",
	path: "/api/library",
	auth: "required",
	request: { body: ProtocolData },
	response: { status: 201, body: z.strictObject({ id: Uuid }) },
});
