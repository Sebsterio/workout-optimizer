// Setup for the component project: jest-dom matchers, an MSW server that rejects any request without a handler,
// RTL cleanup after each test, and a failure on any console.error or console.warn. The spies record every call, even
// when a test mocks console itself, so a test that must log an error or warning needs an explicit opt-out added here.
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
	server.resetHandlers();
	const logged = [...errorSpy.mock.calls, ...warnSpy.mock.calls];
	errorSpy.mockRestore();
	warnSpy.mockRestore();
	expect(logged, "unexpected console.error or console.warn").toEqual([]);
});
afterAll(() => server.close());
