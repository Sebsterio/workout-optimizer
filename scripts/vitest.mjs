// Starts Vitest from the canonical path of the project (`npm test`, `npm run test:api`, `npm run client-test`).
//
// Why: on Windows, a shell can report the drive letter in lower case (VS Code's terminal opens in c:\…). Vitest then
// loads its runner from c:\… while Vite resolves the tests' `import … from "vitest"` to the canonical C:\…, so the
// tests get a second copy of Vitest and fail with "Cannot read properties of undefined (reading 'config')".
// Resolving both the working directory and Vitest's entry point with realpath keeps a single copy.
import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

process.chdir(realpathSync.native(process.cwd()));

const vitestDir = path.dirname(createRequire(import.meta.url).resolve("vitest/package.json"));
const entry = realpathSync.native(path.join(vitestDir, "vitest.mjs"));

await import(pathToFileURL(entry).href);
