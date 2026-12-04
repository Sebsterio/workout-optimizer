// Waiting helpers that do not depend on timers: setImmediate is never faked by the sync tests (fake-indexeddb and
// Dexie need it to run), so these work with fake timers on or off.
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

/** Lets queued IndexedDB and network work run, for checks that something did NOT happen. */
export async function flushIo(rounds = 60): Promise<void> {
	for (let i = 0; i < rounds; i++) await tick();
}

/** Polls `condition` between macrotasks until it holds. Throws when it never does. */
export async function until(
	condition: () => boolean | Promise<boolean>,
	maxRounds = 3000
): Promise<void> {
	for (let i = 0; i < maxRounds; i++) {
		if (await condition()) return;
		await tick();
	}
	throw new Error("until: the condition never became true");
}
