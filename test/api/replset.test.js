// The test database is a replica set, so transactions work (the server uses them from M4 step 8).
import { describe, expect, it } from "vitest";
import { mongoose, useDatabase } from "./helpers.js";

useDatabase();

describe("replica set", () => {
	const scratch = () => mongoose.connection.collection("replset_scratch");

	it("commits a transaction", async () => {
		const session = await mongoose.startSession();
		try {
			await session.withTransaction(async () => {
				await scratch().insertOne({ name: "committed" }, { session });
			});
		} finally {
			await session.endSession();
		}
		expect(await scratch().countDocuments({ name: "committed" })).toBe(1);
	});

	it("leaves nothing behind when a transaction aborts", async () => {
		const session = await mongoose.startSession();
		try {
			await expect(
				session.withTransaction(async () => {
					await scratch().insertOne({ name: "aborted" }, { session });
					throw new Error("abort");
				}),
			).rejects.toThrow("abort");
		} finally {
			await session.endSession();
		}
		expect(await scratch().countDocuments({ name: "aborted" })).toBe(0);
	});
});
