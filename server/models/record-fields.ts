import mongoose from "mongoose";

/** The fields every sync record has (programs, logEntries, settings). */
export const recordFields = {
	userId: { type: mongoose.Schema.Types.ObjectId, required: true },
	id: { type: String, required: true },
	hlc: { type: String, required: true },
	rev: { type: Number, required: true },
	deleted: { type: Boolean, required: true },
	data: { type: mongoose.Schema.Types.Mixed },
	/** Per device (node), the highest clamped stamp this record was sent (server/sync/sync.ts): retries are ignored. */
	clamped: { type: mongoose.Schema.Types.Mixed },
};
