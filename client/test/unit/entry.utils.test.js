import { describe, expect, it } from "vitest";

import {
	getIntensity,
	getRecoveryLevelStyles,
} from "@/containers/tracker/components/entry/entry.utils";

describe("entry.utils", () => {
	it("getIntensity passes values below 3 through and caps the rest as the string '3'", () => {
		expect(getIntensity(0)).toBe(0);
		expect(getIntensity(2)).toBe(2);
		expect(getIntensity(3)).toBe("3");
		expect(getIntensity(7)).toBe("3");
	});

	it("getRecoveryLevelStyles gives the CSS custom properties", () => {
		expect(getRecoveryLevelStyles({ initial: 5, today: 2, done: true })).toEqual({
			"--background-width-multiplier": 5,
			"--background-pos-x-multiplier": 3,
		});
	});
});
