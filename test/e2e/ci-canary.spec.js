import { expect, test } from "@playwright/test";

// Deliberately failing canary for #102: ci-pass must fail when e2e fails. Never merged.
test("CI canary fails on purpose", async () => {
	expect(1).toBe(2);
});
