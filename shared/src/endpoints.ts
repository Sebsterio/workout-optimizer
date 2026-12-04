// Today's endpoints, declared in the contract (ADR 0023). Step 7 routes every one of them through route(), with the
// shapes the client sends today, so behaviour doesn't change beyond the fixes step 7 owns:
// - #33: invalid input is a 400 with field paths, before any handler runs;
// - #32: publishing needs a session, and the author name comes from the account;
// - #44: every path is absolute.
// Their fate: Better Auth replaces the auth endpoints in step 8 (its own client, outside this contract), and
// POST /api/sync replaces the log, program, programs-list and programs-sync endpoints in step 11.
//
// Request objects use z.object (unknown keys are stripped), because today's client sends extra keys (e.g. a whole
// program with its UI flags). The new sync endpoint (sync.ts) uses z.strictObject.
// Approved on #93 (2026-12-04).

import { z } from "zod";

import { endpoint } from "./contract.ts";

// ------------------------------------------------------------------------------------------------------------------
// Today's value shapes

/**
 * Today's program ids: shortid strings, and a published copy's ObjectId string. The format leaves no room for regex
 * metacharacters, so the old programs sync can't be handed a pattern (#34).
 */
const LegacyId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
/** Dates as the client sends them: JSON-serialised Date objects (ISO 8601, UTC), or null before the first change. */
const IsoDate = z.iso.datetime().nullable();
const Name = z.string().trim().min(1).max(100);
const Description = z.string().max(2000);
/** Today's program fields travel as a JSON string (#41 class); step 9's structured program replaces it. */
const FieldsJson = z.string().min(2).max(90_000);

const Program = z.object({
	id: LegacyId,
	name: Name,
	description: Description.optional(),
	fields: FieldsJson,
	dateModified: IsoDate.optional(),
	isPublic: z.boolean().optional(),
	author: z.string().optional(),
});
const LogEntry = z.object({
	/** Today's key, e.g. "Fri Dec 04 2026" (Date.toDateString()). */
	dateStr: z.string().min(1).max(40),
	/** A JSON string of the entry's stats per field. */
	content: z.string().max(20_000),
});
const Session = z.object({ token: z.string(), id: z.string(), name: z.string() });

// ------------------------------------------------------------------------------------------------------------------

export const health = endpoint({
	method: "GET",
	path: "/api/health",
	auth: "none",
	request: {},
	response: { status: 200, body: z.object({ status: z.literal("ok") }) },
});

// Auth, JWT (replaced by Better Auth in step 8) -----------------------------------------------------------------------

export const getUser = endpoint({
	method: "GET",
	path: "/api/auth",
	auth: "required",
	request: {},
	response: { status: 200, body: z.object({ id: z.string(), name: z.string() }) },
});

export const register = endpoint({
	method: "POST",
	path: "/api/auth/register",
	auth: "none",
	request: { body: z.object({ name: Name, email: z.email(), password: z.string().min(1).max(200) }) },
	response: { status: 200, body: Session },
});

export const login = endpoint({
	method: "POST",
	path: "/api/auth/login",
	auth: "none",
	request: { body: z.object({ email: z.email(), password: z.string().min(1).max(200) }) },
	response: { status: 200, body: Session },
});

export const deleteAccount = endpoint({
	method: "POST",
	path: "/api/auth/delete",
	auth: "required",
	request: { body: z.object({ password: z.string().min(1).max(200) }) },
	response: { status: 200, body: null },
});

// Log (retired in step 11) ---------------------------------------------------------------------------------------------

export const createLog = endpoint({
	method: "POST",
	path: "/api/log/create",
	auth: "required",
	request: { body: z.object({ dateModified: IsoDate.optional(), entries: z.array(LogEntry).max(5000) }) },
	response: { status: 201, body: null },
});

export const syncLog = endpoint({
	method: "POST",
	path: "/api/log/sync",
	auth: "required",
	request: { body: z.object({ dateModifiedLocal: IsoDate.optional() }) },
	// 204 when the dates match; see `orNoContent`.
	response: {
		status: 200,
		body: z.object({ dateModified: IsoDate.optional(), entries: z.array(LogEntry) }),
		orNoContent: true,
	},
});

export const deleteLog = endpoint({
	method: "DELETE",
	path: "/api/log",
	auth: "required",
	request: {},
	response: { status: 200, body: null },
});

export const updateLogEntry = endpoint({
	method: "POST",
	path: "/api/log/entry",
	auth: "required",
	// No `content` removes the entry.
	request: { body: LogEntry.partial({ content: true }).extend({ dateModified: IsoDate.optional() }) },
	response: { status: 200, body: null },
});

// Program (retired in step 11) ----------------------------------------------------------------------------------------

export const createProgram = endpoint({
	method: "POST",
	path: "/api/program/create",
	auth: "required",
	request: { body: Program.pick({ id: true, name: true, description: true, fields: true, dateModified: true }) },
	response: { status: 201, body: null },
});

export const updateProgram = endpoint({
	method: "POST",
	path: "/api/program/update",
	auth: "required",
	request: { body: Program.pick({ id: true, name: true, description: true, fields: true, dateModified: true }) },
	// Today a missing program answers an empty 404; under the contract it answers ErrorBody `not_found`.
	response: { status: 200, body: null },
});

export const publishProgram = endpoint({
	method: "POST",
	path: "/api/program/publish",
	// #32: was public, with a client-supplied author name. The author is now the signed-in account's name.
	auth: "required",
	request: { body: Program.pick({ name: true, description: true, fields: true, dateModified: true }) },
	response: { status: 200, body: null },
});

// Programs (sync retired in step 11; the public library stays, ported to step 9's model) ----------------------------

export const listPublicPrograms = endpoint({
	method: "GET",
	path: "/api/programs/public",
	auth: "none",
	request: {},
	// An empty library answers 200 with [] (before step 7: 404 `not_found`; approved on #93).
	response: { status: 200, body: z.array(Program) },
});

export const syncPrograms = endpoint({
	method: "POST",
	path: "/api/programs/sync",
	auth: "required",
	request: { body: z.object({ dateModified: IsoDate.optional() }) },
	// The saved programs in list order; the starter program appears as the string "standard", and a saved id with no
	// program as null.
	response: { status: 200, body: z.array(z.union([Program, z.literal("standard"), z.null()])), orNoContent: true },
});

export const deleteProgram = endpoint({
	method: "DELETE",
	path: "/api/programs/:id",
	auth: "required",
	request: { params: z.object({ id: LegacyId }) },
	response: { status: 200, body: null },
});

export const deleteAllPrograms = endpoint({
	method: "DELETE",
	path: "/api/programs",
	auth: "required",
	request: {},
	response: { status: 200, body: null },
});

// Programs list (retired in step 11) ----------------------------------------------------------------------------------

const ProgramsList = z.object({ saved: z.array(LegacyId).max(500), dateModified: IsoDate.optional() });

export const createProgramsList = endpoint({
	method: "POST",
	path: "/api/programs-list",
	auth: "required",
	request: { body: ProgramsList },
	response: { status: 201, body: null },
});

export const updateProgramsList = endpoint({
	method: "PUT",
	path: "/api/programs-list",
	auth: "required",
	request: { body: ProgramsList },
	response: { status: 200, body: null },
});

export const syncProgramsList = endpoint({
	method: "POST",
	path: "/api/programs-list/sync",
	auth: "required",
	request: { body: z.object({ dateModifiedLocal: IsoDate.optional() }) },
	response: { status: 200, body: ProgramsList, orNoContent: true },
});

export const deleteProgramsList = endpoint({
	method: "DELETE",
	path: "/api/programs-list",
	auth: "required",
	request: {},
	response: { status: 200, body: null },
});
