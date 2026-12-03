// Builds the Express app. Importing this file has no side effects beyond Mongoose's strictQuery setting: it doesn't
// load .env, connect to MongoDB or listen. server.js does those, and tests import the app directly.

const express = require("express");
const mongoose = require("mongoose");
const path = require("path");
const cors = require("cors");
const compression = require("compression");

const authRoutes = require("./routes/api/auth");
const logRoutes = require("./routes/api/log");
const programRoutes = require("./routes/api/program");
const programsRoutes = require("./routes/api/programs");
const ProgramsListRoutes = require("./routes/api/programs-list");

const app = express();

// -------------- Middleware -------------

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

if (process.env.NODE_ENV !== "production") {
	const morgan = require("morgan");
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
	app.use(express.static(path.join(__dirname, "..", "client", "build")));
	app.get("*", (req, res) => {
		res.sendFile(
			path.resolve(__dirname, "..", "client", "build", "index.html")
		);
	});
}

module.exports = app;

// Throwaway change for the M4 live check of the merge guard (ADR 0028). Never merged.
