// Starts one in-memory MongoDB for the whole API test run. The MongoDB version is pinned in the root package.json
// (config.mongodbMemoryServer.version). Each test file connects to its own database (see helpers.js).
import { MongoMemoryServer } from "mongodb-memory-server";

export default async function setup({ provide }) {
	const mongod = await MongoMemoryServer.create();
	provide("mongoUri", mongod.getUri());
	return async () => {
		await mongod.stop();
	};
}
