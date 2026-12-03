// Vitest runs two projects (M2, docs/ROADMAP.md):
// - api:  characterization tests for the Express API (test/api), against an in-memory MongoDB.
// - unit: client unit tests (client/test/unit). They live outside client/src so CRA's Jest never picks them up, and
//         resolve bare imports (axios, shortid) from client/node_modules.
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const clientSrc = fileURLToPath(new URL("./client/src/", import.meta.url));

export default defineConfig({
	test: {
		projects: [
			{
				test: {
					name: "api",
					include: ["test/api/**/*.test.js"],
					environment: "node",
					globalSetup: ["test/api/global-setup.js"],
					// A dummy secret for signing test tokens; no .env is read.
					env: { JWT_SECRET: "test-jwt-secret" },
					testTimeout: 20_000,
					hookTimeout: 120_000,
				},
			},
			{
				root: "./client",
				resolve: {
					// client/jsconfig.json sets baseUrl to src, so the client imports "state/…", "utils/…" and so on.
					alias: [
						{
							find: /^(assets|components|containers|routes|state|utils)\//,
							replacement: `${clientSrc}$1/`,
						},
					],
				},
				test: {
					name: "unit",
					include: ["test/unit/**/*.test.js"],
					environment: "node",
				},
			},
		],
	},
});
