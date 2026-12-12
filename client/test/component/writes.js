// Control over the local writes of a component test: hold them, fail them or count them. They act on the real (fake-indexeddb)
// database, so the code under test is the one the app runs.
import { db } from "@/data/db.ts";
import Dexie from "dexie";

/**
 * Plays another tab's write that commits just before the next one here: runs `change` in a transaction and keeps it
 * open, so every later write queues behind it and no live query has seen it. Resolves once `change` has run; call the
 * result to let it commit. Without `change` it only holds the writes back.
 */
export const holdWrites = async (change = async () => {}) => {
	const released = Promise.withResolvers();
	const started = Promise.withResolvers();
	const done = db.transaction("rw", db.allTables, async () => {
		await change();
		started.resolve();
		await Dexie.waitFor(released.promise);
	});
	await Promise.race([started.promise, done]);
	return async () => {
		released.resolve();
		await done;
	};
};

/** Every write fails with "disk full" until the returned function is called. */
export const failWrites = () => {
	const fail = () => {
		throw new Error("disk full");
	};
	db.outbox.hook("creating", fail);
	db.outbox.hook("updating", fail);
	return () => {
		db.outbox.hook("creating").unsubscribe(fail);
		db.outbox.hook("updating").unsubscribe(fail);
	};
};
