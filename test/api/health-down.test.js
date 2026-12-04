// GET /api/health with no database connection: this file never calls useDatabase(), and Vitest gives each test file its
// own module instance, so no other file's connection is touched.
import { describe, expect, it } from "vitest";

import { api, mongoose } from "./helpers.js";

describe("GET /api/health without a database", () => {
	it("503 { error: unavailable } while Mongoose is not connected", async () => {
		expect(mongoose.connection.readyState).toBe(0);
		const res = await api().get("/api/health");
		expect(res.status).toBe(503);
		expect(res.body).toEqual({ error: { code: "unavailable", message: "Database unavailable" } });
	});
});
