import mongoose from "mongoose";

// A published copy of a protocol, in the public library (step 9). `authorId` is never sent to clients.
const schema = new mongoose.Schema(
	{
		id: { type: String, required: true },
		authorId: { type: mongoose.Schema.Types.ObjectId, required: true },
		author: { type: String, required: true },
		name: { type: String, required: true },
		// `required` would refuse "", which the contract allows.
		description: { type: String, default: "" },
		targets: { type: mongoose.Schema.Types.Mixed, required: true },
		publishedAt: { type: Date, required: true },
	},
	{ strict: "throw", versionKey: false }
);
schema.index({ id: 1 }, { unique: true });
schema.index({ publishedAt: -1 });
schema.index({ authorId: 1 });

export default mongoose.model("PublicProtocol", schema, "publicProtocols");
