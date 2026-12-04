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
		// #34: the ids are interpolated into a $regex pattern. Retired in step 11 with this endpoint; the contract's id
		// format (no regex metacharacters) is what makes it safe until then.
		const programIdsRegex = programIds.map((programId) => `(${programId})`).join("|");
		const foundPrograms = await Program.find({ id: { $regex: programIdsRegex } });

		// Sort found programs in same order as programsList. An id with no program is left out (the old answer had a
		// null there, which the contract doesn't allow).
		const sorted: (ReturnType<typeof toProgram> | "standard")[] = [];
		for (const id of programIds) {
			if (id === "standard") sorted.push(id);
			else {
				const found = foundPrograms.find((program) => program.id === id);
				if (found) sorted.push(toProgram(found));
			}
		}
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
