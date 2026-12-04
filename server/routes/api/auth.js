import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

import auth from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import User from "../../models/user.js";

const router = express.Router();

// ---------------- Get user data ----------------

// @access: private (token)

router.get("/", auth, async (req, res) => {
	const { userId } = req;
	const user = await User.findById(userId).select("-password");
	if (!user) throw new HttpError(400, "bad_request", "User Does not exist");

	res.status(200).json({
		id: user.id,
		name: user.name,
	});
});

// ------------------- Register -------------------

// @access: public

router.post("/register", async (req, res) => {
	const { name, email, password } = req.body ?? {};

	if (!name || !email || !password)
		throw new HttpError(400, "bad_request", "Missing fields");

	const user = await User.findOne({ email });
	if (user) throw new HttpError(403, "forbidden", "User already exists");

	// Create user and add to DB
	const salt = await bcrypt.genSalt(10);
	const hash = await bcrypt.hash(password, salt);

	const newUser = new User({
		name,
		email,
		password: hash,
	});

	const savedUser = await newUser.save();

	const token = jwt.sign({ userId: savedUser.id }, process.env.JWT_SECRET);

	res.status(200).json({
		token,
		id: savedUser.id,
		name: savedUser.name,
	});
});

// ------------------- Login -------------------

// @access: public

router.post("/login", async (req, res) => {
	const { email, password } = req.body ?? {};
	if (!email || !password)
		throw new HttpError(400, "bad_request", "Missing credentials");

	const user = await User.findOne({ email });
	if (!user) throw new HttpError(400, "bad_request", "User does not exist");

	const isMatch = await bcrypt.compare(password, user.password);
	if (!isMatch) throw new HttpError(400, "bad_request", "Invalid credentials");

	const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET);

	res.status(200).json({
		token,
		id: user.id,
		name: user.name,
	});
});

// ---------------- Remove user ----------------

router.post("/delete", auth, async (req, res) => {
	const { password } = req.body ?? {};
	if (!password) throw new HttpError(400, "bad_request", "Missing credentials");

	const { userId } = req;
	const user = await User.findById(userId);
	if (!user) throw new HttpError(400, "bad_request", "User does not exist");

	const isMatch = await bcrypt.compare(password, user.password);
	if (!isMatch) throw new HttpError(400, "bad_request", "Invalid credentials");

	await User.findByIdAndDelete(userId);
	res.status(200).send();
});

// ----------------------------------------------------------------

export default router;
