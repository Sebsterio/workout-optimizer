// Shared setup of the sync tests: the sync service is started signed in and in account mode, and stopped after each test.
// Defaults keep the automatic triggers out of the way (a 60 s debounce and interval); a test that exercises a trigger
// passes its own small values. The tests drive the service with `await syncNow()`.
import { setMode } from "@/data/meta.ts";
import { startSync } from "@/sync/sync-service.ts";
import { afterEach, beforeEach } from "vitest";

type StartOptions = Parameters<typeof startSync>[0];

export function syncHarness() {
	let stop: (() => void) | undefined;
	beforeEach(async () => {
		await setMode("account");
	});
	afterEach(() => {
		stop?.();
		stop = undefined;
	});
	return {
		start(options: Partial<StartOptions> = {}) {
			stop?.();
			stop = startSync({
				isSignedIn: () => true,
				debounceMs: 60_000,
				intervalMs: 60_000,
				...options,
			});
			return stop;
		},
		/** Starts with the service's own timing (2 s debounce, 60 s interval), for the one test that checks the defaults. */
		startWithDefaultTiming() {
			stop?.();
			stop = startSync({ isSignedIn: () => true });
			return stop;
		},
	};
}
