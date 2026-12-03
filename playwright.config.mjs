// End-to-end tests (M2): Chromium against a production build of the client, served by server.js and backed by an
// in-memory MongoDB (test/e2e/server.mjs). Build first: `npm run client-build; npm run test:e2e`.
import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT || 5055);

export default defineConfig({
	testDir: "test/e2e",
	testMatch: "**/*.spec.js",
	// The flows share one database and run in order.
	workers: 1,
	fullyParallel: false,
	retries: 0,
	forbidOnly: !!process.env.CI,
	reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
	use: {
		baseURL: `http://localhost:${port}`,
		viewport: { width: 1280, height: 800 },
		timezoneId: "UTC",
		locale: "en-GB",
		trace: "retain-on-failure",
	},
	projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } }],
	webServer: {
		command: "node test/e2e/server.mjs",
		url: `http://localhost:${port}/`,
		env: { E2E_PORT: String(port) },
		reuseExistingServer: !process.env.CI,
		timeout: 180_000,
		stdout: "pipe",
	},
});
