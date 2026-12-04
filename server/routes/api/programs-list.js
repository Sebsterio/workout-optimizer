import express from "express";

import auth from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import ProgramsList from "../../models/programs-list.js";

const router = express.Router();

// ------------------------- Create list --------------------------

// @access: owner only

router.post("/", auth, async (req, res) => {
	const { userId } = req;
	const { saved, dateModified } = req.body ?? {};

	const newList = new ProgramsList({ userId, saved, dateModified });
	await newList.save();

	res.status(201).send();
});

// ------------------------- Update list --------------------------

router.put("/", auth, async (req, res) => {
	const { userId } = req;
	const { saved, dateModified } = req.body ?? {};

	const list = await ProgramsList.findOneAndUpdate(
		{ userId },
		{ $set: { saved, dateModified } }
	);
	if (!list) throw new HttpError(400, "bad_request", "List not found");

	res.status(200).send();
});

// ------------------------- Sync list --------------------------
// GET if newer than local
// TODO: POST if newere than remote

router.post("/sync", auth, async (req, res) => {
	const { userId } = req;
	const list = await ProgramsList.findOne({ userId });
	if (!list) throw new HttpError(404, "not_found", "Programs list not found");

	const localDate = req.body?.dateModifiedLocal;
	const dateModifiedLocal = localDate ? new Date().getTime(localDate) : 0;
	const dateModifiedRemote = list.dateModified ? list.dateModified.getTime() : 0;

	if (dateModifiedRemote === dateModifiedLocal) return res.status(204).send();

	res.status(200).json(list);
});

// ------------------------- Delete list --------------------------

router.delete("/", auth, async (req, res) => {
	const { userId } = req;
	await ProgramsList.deleteMany({ userId });

	res.status(200).send();
});

// ----------------------------------------------------------------

export default router;
