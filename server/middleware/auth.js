import jwt from "jsonwebtoken";

import { HttpError } from "./errors.js";

// convert token into userId
function auth(req, _res, next) {
	const token = req.header("x-auth-token");
	if (!token)
		throw new HttpError(401, "unauthorized", "Missing auth token. Please sign in.");
	try {
		const decodedToken = jwt.verify(token, process.env.JWT_SECRET);
		req.userId = decodedToken.userId;
	} catch {
		throw new HttpError(401, "unauthorized", "Invalid auth token");
	}
	next();
}

export default auth;
