// Edits of a saved protocol and its targets, by id (P-15 to P-30). Each reads the record and patches it in one
// transaction, so a change made since the screen was drawn (another tab, a sync) stays, and whatever depends on the
// record (the 30 targets, unique names) is decided against it as it is now. When the protocol or target is gone, an
// edit throws and writes nothing: it never brings a deleted record back.
import type { ProtocolData } from "@workout-optimizer/shared";

import { db } from "./db.ts";
import type { AppDatabase } from "./db.ts";
import {
	MAX_TARGETS,
	addTarget,
	deleteTarget,
	duplicateTarget,
	hideTarget,
	moveTarget,
	replaceTarget,
	showTarget,
	validateTarget,
} from "./protocol-targets.ts";
import type { Target } from "./protocol-targets.ts";
import { deleteEntriesOf, getProtocol } from "./protocols.ts";
import type { SavedProtocol } from "./protocols.ts";
import { putProtocol, write } from "./write.ts";

/** What the protocol editor's Save can change. */
export type ProtocolChanges = Partial<Pick<ProtocolData, "name" | "description">>;
/** What the target editor's Save can change; an empty description removes it. */
export type TargetChanges = Partial<Omit<Target, "id" | "hidden">>;

const gone = (what: "protocol was deleted" | "target was removed") =>
	new Error(`This ${what} in another tab or on another device. Nothing was changed.`);

/** The protocol as it is now. Only inside `write`. */
async function currentProtocol(database: AppDatabase, protocolId: string): Promise<SavedProtocol> {
	const protocol = await getProtocol(protocolId, database);
	if (!protocol) throw gone("protocol was deleted");
	return protocol;
}

/** Replaces the target list, and nothing else, with what `edit` makes of the current one. Only inside `write`. */
async function putTargets(
	database: AppDatabase,
	protocolId: string,
	edit: (targets: Target[]) => Target[]
) {
	const { id, ...data } = await currentProtocol(database, protocolId);
	const targets = edit(data.targets);
	// Nothing to write (a move at the end of the list): a new stamp would only beat other devices' changes
	const isSame =
		targets.length === data.targets.length && targets.every((t, i) => t === data.targets[i]);
	if (!isSame) await putProtocol(database, id, { ...data, targets });
}

/** `putTargets` for an edit of one target, which must still be in the protocol. Only inside `write`. */
const putTarget = (
	database: AppDatabase,
	protocolId: string,
	targetId: string,
	edit: (targets: Target[], target: Target) => Target[]
) =>
	putTargets(database, protocolId, (targets) => {
		const target = targets.find((t) => t.id === targetId);
		if (!target) throw gone("target was removed");
		return edit(targets, target);
	});

function refuseWhenFull(targets: Target[]) {
	if (targets.length >= MAX_TARGETS)
		throw new Error(`A protocol holds at most ${MAX_TARGETS} targets.`);
}

/** No description is stored as no field, not as an empty one (P-25). */
function withoutEmptyDescription(target: Target): Target {
	const cleaned = { ...target };
	if (!cleaned.description) delete cleaned.description;
	return cleaned;
}

/** Refuses a target that breaks the target editor's rules (P-25 to P-29) among the protocol's other targets. */
function refuseInvalid(targets: Target[], target: Target) {
	const others = targets.filter((t) => t.id !== target.id).map((t) => t.name);
	const problem = validateTarget(target, others);
	if (problem) throw new Error(problem);
}

/** Changes the given fields only (P-15). Returns the protocol as saved: the schema trims the name. */
export const updateProtocol = (
	protocolId: string,
	changes: ProtocolChanges,
	database: AppDatabase = db
): Promise<SavedProtocol> =>
	write(database, async () => {
		const { id, ...data } = await currentProtocol(database, protocolId);
		if (Object.keys(changes).length) await putProtocol(database, id, { ...data, ...changes });
		return currentProtocol(database, id);
	});

/** Adds a new target at the end of the list (P-17), unless the protocol is full by now (P-19). */
export const addTargetTo = (protocolId: string, target: Target, database: AppDatabase = db) =>
	write(database, () =>
		putTargets(database, protocolId, (targets) => {
			refuseWhenFull(targets);
			refuseInvalid(targets, target);
			return addTarget(targets, withoutEmptyDescription(target));
		})
	);

/** Changes the given fields only; the target keeps its id, its place and its hidden flag (P-22, P-30). */
export const updateTarget = (
	protocolId: string,
	targetId: string,
	changes: TargetChanges,
	database: AppDatabase = db
) =>
	write(database, () =>
		putTarget(database, protocolId, targetId, (targets, target) => {
			const updated = withoutEmptyDescription({ ...target, ...changes });
			refuseInvalid(targets, updated);
			return Object.keys(changes).length ? replaceTarget(targets, targetId, updated) : targets;
		})
	);

/** Inserts a copy before the original (P-18), unless the protocol is full by now (P-19). */
export const duplicateTargetIn = (
	protocolId: string,
	targetId: string,
	database: AppDatabase = db
) =>
	write(database, () =>
		putTarget(database, protocolId, targetId, (targets) => {
			refuseWhenFull(targets);
			return duplicateTarget(targets, targetId);
		})
	);

/** Up and Down (P-16). */
export const moveTargetIn = (
	protocolId: string,
	targetId: string,
	direction: "up" | "down",
	database: AppDatabase = db
) =>
	write(database, () =>
		putTarget(database, protocolId, targetId, (targets) => moveTarget(targets, targetId, direction))
	);

/** Hide (P-21): the target stays in its place, hidden. A target hidden meanwhile stays as it is. */
export const hideTargetIn = (protocolId: string, targetId: string, database: AppDatabase = db) =>
	write(database, () =>
		putTarget(database, protocolId, targetId, (targets, target) =>
			target.hidden ? targets : hideTarget(targets, targetId)
		)
	);

/** Show (P-20): the target returns to the end of the list. A target shown meanwhile stays where it is. */
export const showTargetIn = (protocolId: string, targetId: string, database: AppDatabase = db) =>
	write(database, () =>
		putTarget(database, protocolId, targetId, (targets, target) =>
			target.hidden ? showTarget(targets, targetId) : targets
		)
	);

/** Removes a target: Archive (P-21), or with `deleteData` Delete, which deletes its entries too, all or nothing. */
export const deleteTargetFrom = (
	protocolId: string,
	targetId: string,
	database: AppDatabase = db,
	options: { deleteData?: boolean } = {}
) =>
	write(database, async () => {
		await putTarget(database, protocolId, targetId, (targets) => deleteTarget(targets, targetId));
		if (options.deleteData) await deleteEntriesOf(database, [targetId]);
	});
