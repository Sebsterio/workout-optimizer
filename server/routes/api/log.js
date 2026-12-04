import express from "express";

import auth from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import Log from "../../models/log.js";

const router = express.Router();

// ------------------ Create log -------------------

// @access: log owner only

router.post("/create", auth, async (req, res) => {
	const { userId } = req;
	const { dateModified, PTs, entries } = req.body ?? {};
	const newLog = new Log({ userId, dateModified, PTs, entries });
	await newLog.save();
	res.status(201).send();
});

// ------------------- Get log -------------------

// @access: log owner and  PT

router.post("/sync", auth, async (req, res) => {
	const { userId } = req;
	const log = await Log.findOne({ userId });
	if (!log) throw new HttpError(404, "not_found", "Log not found");

	const localDate = req.body?.dateModifiedLocal;
	const dateModifiedLocal = localDate ? new Date().getTime(localDate) : 0;
	const dateModifiedRemote = log.dateModified ? log.dateModified.getTime() : 0;

	if (dateModifiedRemote === dateModifiedLocal) return res.status(204).send();
	else res.status(200).json(log);
});

// ------------------ Delete log -------------------

// @access: log owner only

router.delete("/", auth, async (req, res) => {
	const { userId } = req;
	const log = await Log.findOne({ userId });
	if (!log) throw new HttpError(400, "bad_request", "Log does not exist");

	await Log.findOneAndDelete({ userId });
	res.status(200).send();
});

// ---------------- Add / update / remove entry -----------------

// @access: log owner and  PT

router.post("/entry", auth, async (req, res) => {
	const { userId } = req;
	const { dateStr, content, dateModified } = req.body ?? {};

	const log = await Log.findOne({ userId });
	if (!log) throw new HttpError(400, "bad_request", "Log not found");

	const entry = log.entries.find((entry) => entry.dateStr === dateStr);

	// add new entry
	if (!entry && content) {
		log.entries.push({ dateStr, content: content });
	}
	// update entry
	else if (entry && content) {
		entry.content = content;
	}
	// delete entry
	else if (entry && !content) {
		log.entries = log.entries.filter((entry) => entry.dateStr !== dateStr);
	} else {
		throw new HttpError(400, "bad_request", "Unable to remove a non-existing entry");
	}
	log.dateModified = dateModified;
	await log.save();

	res.status(200).send();
});

// ----------------------------------------------------------------

export default router;
