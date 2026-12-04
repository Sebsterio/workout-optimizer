import { randomUUID } from "node:crypto";
import { endpoints, type PublicProgram as PublicProgramBody } from "@workout-optimizer/shared";
import mongoose from "mongoose";

import PublicProgram from "../models/public-program.ts";
import type { Route } from "../route.ts";

const LIBRARY_PAGE = 20;

export function register(route: Route): void {
	route(endpoints.listLibrary, async () => {
		const docs = await PublicProgram.find({}, { _id: 0, authorId: 0 }).sort({ publishedAt: -1 }).limit(LIBRARY_PAGE).lean();
		return docs.map(({ id, name, description, fields, author, publishedAt }): PublicProgramBody => ({
			id,
			name,
			description,
			fields: fields as PublicProgramBody["fields"],
			author,
			publishedAt: publishedAt.toISOString(),
		}));
	});

	route(endpoints.publishToLibrary, async ({ user, body }) => {
		const id = randomUUID();
		await PublicProgram.create({
			id,
			authorId: new mongoose.Types.ObjectId(user.id),
			author: user.name,
			name: body.name,
			description: body.description,
			fields: body.fields,
			publishedAt: new Date(),
		});
		return { id };
	});
}
