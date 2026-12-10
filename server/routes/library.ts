import { randomUUID } from "node:crypto";
import { endpoints, type PublicProtocol as PublicProtocolBody } from "@workout-optimizer/shared";
import mongoose from "mongoose";

import PublicProtocol from "../models/public-protocol.ts";
import type { Route } from "../route.ts";

const LIBRARY_PAGE = 20;

export function register(route: Route): void {
	route(endpoints.listLibrary, async () => {
		const docs = await PublicProtocol.find({}, { _id: 0, authorId: 0 }).sort({ publishedAt: -1 }).limit(LIBRARY_PAGE).lean();
		return docs.map(({ id, name, description, targets, author, publishedAt }): PublicProtocolBody => ({
			id,
			name,
			description,
			targets: targets as PublicProtocolBody["targets"],
			author,
			publishedAt: publishedAt.toISOString(),
		}));
	});

	route(endpoints.publishToLibrary, async ({ user, body }) => {
		const id = randomUUID();
		await PublicProtocol.create({
			id,
			authorId: new mongoose.Types.ObjectId(user.id),
			author: user.name,
			name: body.name,
			description: body.description,
			targets: body.targets,
			publishedAt: new Date(),
		});
		return { id };
	});
}
