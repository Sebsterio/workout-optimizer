import express from "express";

import auth from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import Program from "../../models/program.js";
import ProgramsList from "../../models/programs-list.js";

const router = express.Router();

// ---------------------- Get public programs -----------------------

// @access: all

router.get("/public", async (_req, res) => {
	const programs = await Program.find({ isPublic: true }).limit(10);
	if (!programs.length) throw new HttpError(404, "not_found", "No programs found");
	res.status(200).json(programs);
});

// ------------------------ Get own programs -------------------------

// @access: user

// Get all programs corresponding to user's remote programs-list if newer than local
router.post("/sync", auth, async (req, res) => {
	const { userId } = req;
	const { dateModified } = req.body ?? {};

	// Get list of user's programs IDs
	const programsList = await ProgramsList.findOne({ userId });

	if (!programsList)
		throw new HttpError(404, "not_found", "Programs list not found");

	// Determine which version is more recent
	const dateModifiedLocal = dateModified ? new Date(dateModified).getTime() : 0;
	const dateModifiedRemote = programsList.dateModified
		? programsList.dateModified.getTime()
		: 0;

	if (dateModifiedRemote === dateModifiedLocal) return res.status(204).send();

	// Get programs data
	const programIds = programsList.saved;
	const programIdsRegex = programIds
		.map((programId) => `(${programId})`)
		.join("|");
	const foundPrograms = await Program.find({
		id: { $regex: programIdsRegex },
	});

	// Sort found programs in same order as programsList
	const sortedPrograms = programIds.map((id) =>
		id === "standard" ? id : foundPrograms.find((program) => program.id === id)
	);

	res.status(200).json(sortedPrograms);
});

// -------------------- Delete own program -------------------

// @access: program owner only

router.delete("/:id", auth, async (req, res) => {
	const { userId, params } = req;
	const { id } = params;

	const program = await Program.findOne({ id });
	if (!program) throw new HttpError(400, "bad_request", "Program does not exist");
	if (program.userId !== userId)
		throw new HttpError(400, "bad_request", "Unauthorized");

	await Program.findOneAndDelete({ id, userId });
	res.status(200).send();
});

// ---------------- Delete all own private programs ----------------

// @access: program owner only

router.delete("/", auth, async (req, res) => {
	const { userId } = req;
	await Program.deleteMany({ userId });
	res.status(200).send();
});

// ----------------------------------------------------------------

export default router;
