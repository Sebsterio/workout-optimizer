import express from "express";

import auth from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import Program from "../../models/program.js";

const router = express.Router();

// ------------------ Create program -------------------

// @access: program owner only

router.post("/create", auth, async (req, res) => {
	const { userId } = req;
	const { id, name, description, dateModified, fields } = req.body ?? {};

	const newProgram = new Program({
		id,
		userId,
		name,
		description,
		dateModified,
		fields,
	});
	await newProgram.save();
	res.status(201).send();
});

// ---------------- Update own program -----------------

// @access: program owner and PT

router.post("/update", auth, async (req, res) => {
	const { userId } = req;
	const { id, name, description, fields, dateModified } = req.body ?? {};

	const program = await Program.findOne({ id });

	if (!program) return res.status(404).send();
	if (program.userId !== userId)
		throw new HttpError(401, "unauthorized", "Unauthorized");

	await Program.findOneAndUpdate(
		{ id },
		{ name, description, fields, dateModified }
	);

	res.status(200).send();
});

// ------------------ Publish program -------------------

router.post("/publish", async (req, res) => {
	const { author, name, description, dateModified, fields } = req.body ?? {};

	const publicProgram = new Program({
		author: author || "Guest",
		isPublic: true,
		name,
		description,
		dateModified,
		fields,
	});

	const savedProgram = await publicProgram.save();
	savedProgram.id = savedProgram._id;
	await savedProgram.save();

	res.status(200).send();
});

// ----------------------------------------------------------------

export default router;
