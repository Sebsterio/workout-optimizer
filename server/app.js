// Builds the Express app. Importing this file has no side effects beyond Mongoose's strictQuery setting: it doesn't
// load .env, connect to MongoDB or listen. server/server.js does those, and tests import the app directly.

import express from "express";
import mongoose from "mongoose";
import path from "path";
import cors from "cors";
import compression from "compression";

import authRoutes from "./routes/api/auth.js";
import logRoutes from "./routes/api/log.js";
import programRoutes from "./routes/api/program.js";
import programsRoutes from "./routes/api/programs.js";
import ProgramsListRoutes from "./routes/api/programs-list.js";

const app = express();

// -------------- Middleware -------------

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

if (process.env.NODE_ENV !== "production") {
	const { default: morgan } = await import("morgan");
	app.use(morgan("dev"));
}

if (process.env.NODE_ENV === "production") {
	app.use(compression());
}

// ---------------- Mongo ----------------

// Keep Mongoose 5's query filtering (Mongoose 6 defaults strictQuery to true).
mongoose.set("strictQuery", false);

// --------------- Routing ---------------

app.use("/api/auth", authRoutes);
app.use("/api/log", logRoutes);
app.use("/api/program", programRoutes);
app.use("/api/programs", programsRoutes);
app.use("/api/programs-list", ProgramsListRoutes);

// Serve static assets in production
if (process.env.NODE_ENV === "production") {
	app.use(express.static(path.join(import.meta.dirname, "..", "client", "build")));
	app.get("*", (req, res) => {
		res.sendFile(
			path.resolve(import.meta.dirname, "..", "client", "build", "index.html")
		);
	});
}

export default app;
