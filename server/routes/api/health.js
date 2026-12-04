import express from "express";
import mongoose from "mongoose";

import { HttpError } from "../../middleware/errors.js";

const router = express.Router();

const PING_TIMEOUT_MS = 2000;

/** True when the connection is up and the database answers a ping. */
async function databaseIsUp() {
	if (mongoose.connection.readyState !== 1) return false;
	let timer;
	try {
		const timeout = new Promise((_, reject) => {
			timer = setTimeout(() => reject(new Error("ping timed out")), PING_TIMEOUT_MS);
		});
		await Promise.race([mongoose.connection.db.admin().ping(), timeout]);
		return true;
	} catch {
		return false;
	} finally {
		clearTimeout(timer);
	}
}

// @access: public

router.get("/", async (_req, res) => {
	if (!(await databaseIsUp())) throw new HttpError(503, "unavailable", "Database unavailable");
	res.status(200).json({ status: "ok" });
});

export default router;
