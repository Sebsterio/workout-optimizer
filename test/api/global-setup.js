// Starts one in-memory single-node MongoDB replica set (transactions need one) for the whole API test run. The MongoDB version is pinned in the root package.json
// (config.mongodbMemoryServer.version). Each test file connects to its own database (see helpers.js).
import { MongoMemoryReplSet } from "mongodb-memory-server";

export default async function setup({ provide }) {
	const mongod = await MongoMemoryReplSet.create({
		replSet: { count: 1, storageEngine: "wiredTiger" },
		instanceOpts: [{ launchTimeout: 60_000 }],
	});
	provide("mongoUri", mongod.getUri());
	return async () => {
		await mongod.stop();
	};
}
