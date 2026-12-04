// Shared Playwright fixtures: every spec imports `test` and `expect` from here instead of "@playwright/test".
//
// Console fixture (#89): a test fails on any console `error` or `warning` and on any uncaught page error (`pageerror`).
// Exceptions are declared per test with the `allowConsole` option and must link an issue:
//   test.use({ allowConsole: [{ pattern: /destructure/, issue: "https://github.com/…/issues/54" }] });
// `pattern` is a RegExp matched against the message text. An entry without an `issue` URL is rejected.
import { expect, test as base } from "@playwright/test";

// The one built-in exception: when an API call answers 4xx/5xx, Chromium logs "Failed to load resource: the server
// responded with a status of 404 (Not Found)" as a console error. That line is the browser's network log, not app
// output; API answers are asserted through `ApiLog`, so the fixture ignores exactly that message shape.
const NETWORK_LOG = /^Failed to load resource: the server responded with a status of [45]\d\d\b/;

export const test = base.extend({
	allowConsole: [[], { option: true }],

	page: async ({ page, allowConsole }, use) => {
		for (const entry of allowConsole) {
			if (!(entry.pattern instanceof RegExp) || !/^https:\/\/github\.com\/.+\/issues\/\d+$/.test(entry.issue ?? "")) {
				throw new Error("allowConsole entries need a RegExp `pattern` and an `issue` URL");
			}
		}
		const allowed = (text) => allowConsole.some((entry) => entry.pattern.test(text));
		const problems = [];

		page.on("console", (msg) => {
			const type = msg.type();
			if (type !== "error" && type !== "warning") return;
			const text = msg.text();
			if (NETWORK_LOG.test(text) || allowed(text)) return;
			problems.push(`console.${type}: ${text}`);
		});
		page.on("pageerror", (err) => {
			const text = err.message;
			if (!allowed(text)) problems.push(`pageerror: ${text}`);
		});

		await use(page);

		expect(problems, "unexpected console output or page errors").toEqual([]);
	},
});

export { expect };
