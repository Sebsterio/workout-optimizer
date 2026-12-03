// Entry point: load .env, then connect to MongoDB and listen. The app itself is built in server/app.js.

// Load .env before the app is built: server/app.js reads NODE_ENV while building.
require("dotenv").config();

const mongoose = require("mongoose");

const app = require("./server/app");

mongoose
	.connect(process.env.MONGO_URI)
	.then(() => console.log("MongoDB Connected..."))
	.catch((err) => console.log(err));

const port = process.env.PORT || 5000;

app.listen(port, (err) => {
	if (err) throw err;
	console.log(`Server started on PORT ${port}`);
});
