import { endpoints } from "@workout-optimizer/shared";

import { HttpError } from "../middleware/errors.ts";
import Program from "../models/program.ts";
import User from "../models/user.ts";
import type { Route } from "../route.ts";
import { toDate } from "./convert.ts";

export function register(route: Route): void {
	// ------------------ Create program -------------------

	route(endpoints.createProgram, async ({ userId, body }) => {
		const { id, name, description, dateModified, fields } = body;
		await new Program({ id, userId, name, description, dateModified: toDate(dateModified), fields }).save();
	});

	// ---------------- Update own program -----------------

	route(endpoints.updateProgram, async ({ userId, body }) => {
		const { id, name, description, fields, dateModified } = body;

		const program = await Program.findOne({ id });
		if (!program) throw new HttpError(404, "not_found", "Program not found");
		if (program.userId !== userId) throw new HttpError(401, "unauthorized", "Unauthorized");

		await Program.findOneAndUpdate({ id, userId }, { name, description, fields, dateModified: toDate(dateModified) });
	});

	// ------------------ Publish program -------------------

	route(endpoints.publishProgram, async ({ userId, body }) => {
		const { name, description, dateModified, fields } = body;

		// #32: the author is the signed-in account's name, never a client-supplied one.
		const user = await User.findById(userId).select("name");
		if (!user) throw new HttpError(400, "bad_request", "User does not exist");

		const publicProgram = new Program({
			author: user.name,
			isPublic: true,
			name,
			description,
			dateModified: toDate(dateModified),
			fields,
		});
		// A published copy's id is its own ObjectId string.
		publicProgram.id = publicProgram._id.toString();
		await publicProgram.save();
	});
}
