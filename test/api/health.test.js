// GET /api/health with the database up (the 503 cases: health-down.test.js, which never connects).
import { describe, expect, it, vi } from "vitest";

import { api, mongoose, useDatabase } from "./helpers.js";

useDatabase();

describe("GET /api/health", () => {
	it("200 { status: ok } when the database is connected and answers a ping", async () => {
		const res = await api().get("/api/health");
		expect(res.status).toBe(200);
		expect(res.body).toEqual({ status: "ok" });
	});

	it("503 when connected but the ping fails", async () => {
		const spy = vi
			.spyOn(mongoose.connection.db, "admin")
			.mockReturnValue({ ping: () => Promise.reject(new Error("boom")) });
		try {
			const res = await api().get("/api/health");
			expect(res.status).toBe(503);
			expect(res.body).toEqual({ error: { code: "unavailable", message: "Database unavailable" } });
		} finally {
			spy.mockRestore();
		}
	});
});
