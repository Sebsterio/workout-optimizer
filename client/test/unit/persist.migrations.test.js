import { describe, expect, it } from "vitest";

import { migrations } from "@/state/root-reducer";

describe("persisted-state migrations", () => {
	it("1: drops the JWT that older versions kept in user.token, and keeps the rest", () => {
		const old = {
			user: { id: "u1", name: "A", token: "eyJ.old.jwt", isIncognito: false },
			log: { entries: {} },
		};
		const migrated = migrations[1](old);
		expect(migrated.user).toEqual({ id: "u1", name: "A", isIncognito: false });
		expect(migrated.log).toBe(old.log);
		expect(JSON.stringify(migrated)).not.toContain("eyJ.old.jwt");
	});

	it("1: leaves a state without a token as it is", () => {
		const state = { user: { id: null } };
		expect(migrations[1](state)).toBe(state);
		expect(migrations[1](undefined)).toBeUndefined();
	});
});
