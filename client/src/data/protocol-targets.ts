// Edits of a protocol's target list. Pure: each returns a new array and leaves its input alone. Targets are matched by id
// (an entry refers to its target by id), not by object identity.
import type { ProtocolData } from "@workout-optimizer/shared";

import { truncate } from "@/utils/text";

export type Target = ProtocolData["targets"][number];

/** A protocol has at most this many targets (shared/src/sync.ts). */
export const MAX_TARGETS = 30;
const COPY_SUFFIX = " (copy)";
const MAX_TARGET_NAME = 50;

/** The new target goes first. At the limit nothing is added. */
export const addTarget = (targets: Target[], target: Target): Target[] =>
	targets.length >= MAX_TARGETS ? [...targets] : [target, ...targets];

export const deleteTarget = (targets: Target[], targetId: string): Target[] =>
	targets.filter((f) => f.id !== targetId);

export const replaceTarget = (targets: Target[], targetId: string, replacement: Target): Target[] =>
	targets.map((f) => (f.id === targetId ? replacement : f));

/**
 * Inserts a copy before the original. The copy is a new target (new id), so it has its own history. Its name is cut so
 * that name + " (copy)" fits the schema; at the target limit nothing is added.
 */
export function duplicateTarget(targets: Target[], targetId: string): Target[] {
	const index = targets.findIndex((f) => f.id === targetId);
	const original = targets[index];
	if (!original || targets.length >= MAX_TARGETS) return [...targets];
	const name = truncate(original.name, MAX_TARGET_NAME - COPY_SUFFIX.length) + COPY_SUFFIX;
	const copy: Target = { ...original, id: crypto.randomUUID(), name };
	return [...targets.slice(0, index), copy, ...targets.slice(index)];
}

/** Swaps the target with its neighbour; at either end nothing changes. */
export function moveTarget(
	targets: Target[],
	targetId: string,
	direction: "up" | "down"
): Target[] {
	const from = targets.findIndex((f) => f.id === targetId);
	const to = direction === "up" ? from - 1 : from + 1;
	const a = targets[from];
	const b = targets[to];
	if (!a || !b) return [...targets];
	const moved = [...targets];
	moved[from] = b;
	moved[to] = a;
	return moved;
}
