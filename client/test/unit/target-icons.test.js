// The target icon lookup (client/src/assets/icons/target-icons.ts): a stored icon key is a string the schema accepts
// (lowercase letters, digits and dashes), which a library protocol can set to anything of that form.
import { describe, expect, it } from "vitest";

import { DEFAULT_ICON_KEY, getTargetIcon } from "@/assets/icons/target-icons";

describe("getTargetIcon", () => {
	it("P-26: finds a known key, and falls back to the default for an unknown or missing one", () => {
		expect(getTargetIcon("arms")).not.toBe(getTargetIcon(DEFAULT_ICON_KEY));
		expect(getTargetIcon("no-such-icon")).toBe(getTargetIcon(DEFAULT_ICON_KEY));
		expect(getTargetIcon(undefined)).toBe(getTargetIcon(DEFAULT_ICON_KEY));
	});

	// "constructor" is the one inherited name the key pattern allows
	it("P-26: falls back for 'constructor', instead of returning the inherited function", () => {
		expect(getTargetIcon("constructor")).toBe(getTargetIcon(DEFAULT_ICON_KEY));
	});
});
