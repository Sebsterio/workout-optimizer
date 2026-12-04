// Shared Playwright fixtures: every spec imports `test` and `expect` from here instead of "@playwright/test".
//
// Console fixture (#89): a test fails on any console `error` or `warning` and on any uncaught page error (`pageerror`).
// Exceptions are declared per test with the `allowConsole` option and must link an issue:
//   test.use({ allowConsole: [{ pattern: /destructure/, issue: "https://github.com/…/issues/54" }] });
// `pattern` is a RegExp matched against the message text. An entry without an `issue` URL is rejected.
import { expect, test as base } from "@playwright/test";

// The one built-in exception: when an API call answers 4xx/5xx, Chromium logs "Failed to load resource: the server
// responded with a status of 404 (Not Found)" as a console error. That line is the browser's network log, not app
// output; API answers are asserted through `ApiLog`, so the fixture ignores exactly that message shape, and only for
// API URLs (the same test as ApiLog: path starts with /api/). A 404 on a script, stylesheet, manifest or icon fails.
const NETWORK_LOG = /^Failed to load resource: the server responded with a status of [45]\d\d\b/;

function isApiUrl(url) {
	try {
		return new URL(url).pathname.startsWith("/api/");
	} catch {
		return false;
	}
}

/**
 * Starts watching a page (any page a test opens, e.g. in a second browser context). Returns a function that asserts
 * nothing unexpected was logged; call it at the end of the test. `allowConsole` is the option described above.
 */
export function watchConsole(page, allowConsole = []) {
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
		if (NETWORK_LOG.test(text) && isApiUrl(msg.location().url)) return;
		if (allowed(text)) return;
		problems.push(`console.${type}: ${text}`);
	});
	page.on("pageerror", (err) => {
		if (!allowed(err.message)) problems.push(`pageerror: ${err.message}`);
	});

	return () => expect(problems, "unexpected console output or page errors").toEqual([]);
}

export const test = base.extend({
	allowConsole: [[], { option: true }],

	// Hands specs a way to watch extra pages: `const assertClean = watch(page2)`; the fixture asserts them all at the end.
	watch: async ({ allowConsole }, use) => {
		const asserts = [];
		await use((page) => {
			const assertClean = watchConsole(page, allowConsole);
			asserts.push(assertClean);
			return assertClean;
		});
		for (const assertClean of asserts) assertClean();
	},

	page: async ({ page, allowConsole }, use) => {
		const assertClean = watchConsole(page, allowConsole);
		await use(page);
		assertClean();
	},
});

export { expect };
