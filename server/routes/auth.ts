import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { endpoints } from "@workout-optimizer/shared";

import { HttpError } from "../middleware/errors.ts";
import User from "../models/user.ts";
import type { Route } from "../route.ts";

const sign = (userId: string): string => jwt.sign({ userId }, process.env.JWT_SECRET as string);

export function register(route: Route): void {
	// ---------------- Get user data ----------------

	route(endpoints.getUser, async ({ userId }) => {
		const user = await User.findById(userId).select("-password");
		if (!user) throw new HttpError(400, "bad_request", "User Does not exist");
		return { id: user.id, name: user.name };
	});

	// ------------------- Register -------------------

	route(endpoints.register, async ({ body }) => {
		const { name, email, password } = body;

		const user = await User.findOne({ email });
		if (user) throw new HttpError(403, "forbidden", "User already exists");

		// Create user and add to DB
		const salt = await bcrypt.genSalt(10);
		const hash = await bcrypt.hash(password, salt);

		const savedUser = await new User({ name, email, password: hash }).save();
		return { token: sign(savedUser.id), id: savedUser.id, name: savedUser.name };
	});

	// ------------------- Login -------------------

	route(endpoints.login, async ({ body }) => {
		const { email, password } = body;

		const user = await User.findOne({ email });
		if (!user) throw new HttpError(400, "bad_request", "User does not exist");

		const isMatch = await bcrypt.compare(password, user.password);
		if (!isMatch) throw new HttpError(400, "bad_request", "Invalid credentials");

		return { token: sign(user.id), id: user.id, name: user.name };
	});

	// ---------------- Remove user ----------------

	route(endpoints.deleteAccount, async ({ userId, body }) => {
		const user = await User.findById(userId);
		if (!user) throw new HttpError(400, "bad_request", "User does not exist");

		const isMatch = await bcrypt.compare(body.password, user.password);
		if (!isMatch) throw new HttpError(400, "bad_request", "Invalid credentials");

		await User.findByIdAndDelete(userId);
	});
}
