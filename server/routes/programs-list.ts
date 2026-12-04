import { endpoints } from "@workout-optimizer/shared";

import { HttpError } from "../middleware/errors.ts";
import ProgramsList from "../models/programs-list.ts";
import type { Route } from "../route.ts";
import { toDate, toIso } from "./convert.ts";

export function register(route: Route): void {
	// ------------------------- Create list --------------------------

	route(endpoints.createProgramsList, async ({ userId, body }) => {
		const { saved, dateModified } = body;
		await new ProgramsList({ userId, saved, dateModified: toDate(dateModified) }).save();
	});

	// ------------------------- Update list --------------------------

	route(endpoints.updateProgramsList, async ({ userId, body }) => {
		const { saved, dateModified } = body;

		const list = await ProgramsList.findOneAndUpdate({ userId }, { $set: { saved, dateModified: toDate(dateModified) } });
		if (!list) throw new HttpError(400, "bad_request", "List not found");
	});

	// ------------------------- Sync list --------------------------
	// GET if newer than local
	// TODO: POST if newer than remote

	route(endpoints.syncProgramsList, async ({ userId, body }) => {
		const list = await ProgramsList.findOne({ userId });
		if (!list) throw new HttpError(404, "not_found", "Programs list not found");

		// #40: `new Date().getTime(localDate)` ignored its argument and returned now; kept until #40 is fixed.
		const dateModifiedLocal = body.dateModifiedLocal ? Date.now() : 0;
		const dateModifiedRemote = list.dateModified ? list.dateModified.getTime() : 0;

		if (dateModifiedRemote === dateModifiedLocal) return undefined;
		return { saved: [...list.saved], dateModified: toIso(list.dateModified) };
	});

	// ------------------------- Delete list --------------------------

	route(endpoints.deleteProgramsList, async ({ userId }) => {
		await ProgramsList.deleteMany({ userId });
	});
}
