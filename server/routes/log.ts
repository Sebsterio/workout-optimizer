import { endpoints } from "@workout-optimizer/shared";

import { HttpError } from "../middleware/errors.ts";
import Log from "../models/log.ts";
import type { Route } from "../route.ts";
import { toDate, toIso } from "./convert.ts";

export function register(route: Route): void {
	// ------------------ Create log -------------------

	route(endpoints.createLog, async ({ userId, body }) => {
		const { dateModified, entries } = body;
		await new Log({ userId, dateModified: toDate(dateModified), entries }).save();
	});

	// ------------------- Get log -------------------

	route(endpoints.syncLog, async ({ userId, body }) => {
		const log = await Log.findOne({ userId });
		if (!log) throw new HttpError(404, "not_found", "Log not found");

		// #40: the old code called `new Date().getTime(localDate)`, which ignores its argument and returns now. Kept until
		// #40 is fixed (step 11 retires this endpoint).
		const dateModifiedLocal = body.dateModifiedLocal ? Date.now() : 0;
		const dateModifiedRemote = log.dateModified ? log.dateModified.getTime() : 0;

		if (dateModifiedRemote === dateModifiedLocal) return undefined;
		return {
			dateModified: toIso(log.dateModified),
			entries: log.entries.map((e) => ({ dateStr: e.dateStr ?? "", content: e.content ?? "" })),
		};
	});

	// ------------------ Delete log -------------------

	route(endpoints.deleteLog, async ({ userId }) => {
		const log = await Log.findOne({ userId });
		if (!log) throw new HttpError(400, "bad_request", "Log does not exist");

		await Log.findOneAndDelete({ userId });
	});

	// ---------------- Add / update / remove entry -----------------

	route(endpoints.updateLogEntry, async ({ userId, body }) => {
		const { dateStr, content, dateModified } = body;

		const log = await Log.findOne({ userId });
		if (!log) throw new HttpError(400, "bad_request", "Log not found");

		const entry = log.entries.find((entry) => entry.dateStr === dateStr);

		// add new entry
		if (!entry && content) {
			log.entries.push({ dateStr, content });
		}
		// update entry
		else if (entry && content) {
			entry.content = content;
		}
		// delete entry
		else if (entry && !content) {
			log.entries.pull(entry);
		} else {
			throw new HttpError(400, "bad_request", "Unable to remove a non-existing entry");
		}
		log.dateModified = toDate(dateModified);
		await log.save();
	});
}
