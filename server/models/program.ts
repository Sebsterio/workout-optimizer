import mongoose from "mongoose";

const Schema = mongoose.Schema;

// Create Schema
const ProgramSchema = new Schema({
	name: {
		type: String,
		required: true,
	},
	id: String,
	userId: String,
	dateModified: Date,
	fields: {
		type: String,
		required: true,
	},
	description: String,
	isPublic: Boolean,
	author: String,
});

// Old data is abandoned (ADR 0013): step 9 moved this model off `programs`; step 11 deletes it.
const Program = mongoose.model("program", ProgramSchema, "legacyPrograms");

export default Program;
