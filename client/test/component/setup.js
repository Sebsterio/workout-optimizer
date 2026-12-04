// Setup for the component project: jest-dom matchers, an MSW server that rejects any request without a handler,
// RTL cleanup after each test, and a failure on any console.error or console.warn (a test that legitimately logs
// silences it itself, with a comment).
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach, expect, vi } from "vitest";

import { server } from "./server.js";

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));

let errorSpy;
let warnSpy;
beforeEach(() => {
	errorSpy = vi.spyOn(console, "error");
	warnSpy = vi.spyOn(console, "warn");
});
afterEach(() => {
	cleanup();
	const logged = [...errorSpy.mock.calls, ...warnSpy.mock.calls];
	errorSpy.mockRestore();
	warnSpy.mockRestore();
	expect(logged, "unexpected console.error or console.warn").toEqual([]);
	server.resetHandlers();
});
afterAll(() => server.close());
