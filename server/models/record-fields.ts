import mongoose from "mongoose";

/** The fields every sync record has (programs, logEntries, settings). */
export const recordFields = {
	userId: { type: mongoose.Schema.Types.ObjectId, required: true },
	id: { type: String, required: true },
	hlc: { type: String, required: true },
	rev: { type: Number, required: true },
	deleted: { type: Boolean, required: true },
	data: { type: mongoose.Schema.Types.Mixed },
};
