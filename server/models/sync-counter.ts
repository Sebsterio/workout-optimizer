import mongoose from "mongoose";

// The user's revision counter: every push increments it first, which serializes concurrent pushes (ADR 0020).
const schema = new mongoose.Schema(
	{
		userId: { type: mongoose.Schema.Types.ObjectId, required: true },
		rev: { type: Number, required: true },
	},
	{ strict: "throw", versionKey: false }
);
schema.index({ userId: 1 }, { unique: true });

export default mongoose.model("SyncCounter", schema, "syncCounters");
