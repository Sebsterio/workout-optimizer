import { endpoints } from "@workout-optimizer/shared";

import { HttpError } from "../middleware/errors.ts";
import Program from "../models/program.ts";
import ProgramsList from "../models/programs-list.ts";
import type { Route } from "../route.ts";
import { toIso } from "./convert.ts";

/** The stored program as the contract has it (no _id, __v or userId; unset fields left out). */
function toProgram(doc: InstanceType<typeof Program>) {
	return {
		id: doc.id as string,
		name: doc.name,
		...(doc.description != null && { description: doc.description }),
		fields: doc.fields,
		dateModified: toIso(doc.dateModified),
		...(doc.isPublic != null && { isPublic: doc.isPublic }),
		...(doc.author != null && { author: doc.author }),
	};
}

export function register(route: Route): void {
	// ---------------------- Get public programs -----------------------

	route(endpoints.listPublicPrograms, async () => {
		const programs = await Program.find({ isPublic: true }).limit(10);
		return programs.map(toProgram);
	});

	// ------------------------ Get own programs -------------------------

	// Get all programs corresponding to user's remote programs-list if newer than local
	route(endpoints.syncPrograms, async ({ userId, body }) => {
		// Get list of user's programs IDs
		const programsList = await ProgramsList.findOne({ userId });
		if (!programsList) throw new HttpError(404, "not_found", "Programs list not found");

		// Determine which version is more recent
		const dateModifiedLocal = body.dateModified ? new Date(body.dateModified).getTime() : 0;
		const dateModifiedRemote = programsList.dateModified ? programsList.dateModified.getTime() : 0;

		if (dateModifiedRemote === dateModifiedLocal) return undefined;

		// Get programs data
		const programIds = programsList.saved;
		if (!programIds.length) return [];
		// #34: the ids are interpolated into an unanchored $regex pattern (retired in step 11 with this endpoint). The
		// contract's id format keeps regex metacharacters out of new lists, and the read is scoped to the user's own and
		// public programs, so a saved id can't reach another user's private program (ADR 0023: queries are scoped).
		const programIdsRegex = programIds.map((programId) => `(${programId})`).join("|");
		const foundPrograms = await Program.find({
			// eslint-disable-next-line no-restricted-syntax -- #34: the old programs sync, retired in step 11
			id: { $regex: programIdsRegex },
			$or: [{ userId }, { isPublic: true }],
		});

		// Sort found programs in same order as programsList; an id with no program answers null, as before step 7.
		const sorted: (ReturnType<typeof toProgram> | "standard" | null)[] = programIds.map((id) => {
			if (id === "standard") return id;
			const found = foundPrograms.find((program) => program.id === id);
			return found ? toProgram(found) : null;
		});
		return sorted;
	});

	// -------------------- Delete own program -------------------

	route(endpoints.deleteProgram, async ({ userId, params }) => {
		const { id } = params;

		const program = await Program.findOne({ id });
		if (!program) throw new HttpError(400, "bad_request", "Program does not exist");
		if (program.userId !== userId) throw new HttpError(400, "bad_request", "Unauthorized");

		await Program.findOneAndDelete({ id, userId });
	});

	// ---------------- Delete all own private programs ----------------

	route(endpoints.deleteAllPrograms, async ({ userId }) => {
		await Program.deleteMany({ userId });
	});
}
