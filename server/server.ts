// Entry point: load .env, then connect to MongoDB and listen. The app itself is built in server/app.ts.

import path from "node:path";
import dotenv from "dotenv";
import mongoose from "mongoose";

// Load .env before the app is built: server/app.ts reads NODE_ENV while building.
// The server runs with its working directory in server/, but .env stays at the repo root.
dotenv.config({ path: path.join(import.meta.dirname, "..", ".env") });

// Imported dynamically because static imports are hoisted above the dotenv call.
const { default: app } = await import("./app.ts");

mongoose
	.connect(process.env.MONGO_URI as string)
	.then(() => console.log("MongoDB Connected..."))
	.catch((err) => console.log(err));

const port = process.env.PORT || 5000;

app.listen(Number(port), (err?: Error) => {
	if (err) throw err;
	console.log(`Server started on PORT ${port}`);
});
