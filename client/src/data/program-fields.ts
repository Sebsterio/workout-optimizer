// Edits of a program's field list. Pure: each returns a new array and leaves its input alone. Fields are matched by id
// (a log entry refers to its field by id), not by object identity.
import type { ProgramData } from "@workout-optimizer/shared";

export type Field = ProgramData["fields"][number];

/** A program has at most this many fields (shared/src/sync.ts). */
export const MAX_FIELDS = 30;
const COPY_SUFFIX = " (copy)";
const MAX_FIELD_NAME = 50;

/** The new field goes first. At the limit nothing is added. */
export const addField = (fields: Field[], field: Field): Field[] =>
	fields.length >= MAX_FIELDS ? [...fields] : [field, ...fields];

export const deleteField = (fields: Field[], fieldId: string): Field[] =>
	fields.filter((f) => f.id !== fieldId);

export const replaceField = (fields: Field[], fieldId: string, replacement: Field): Field[] =>
	fields.map((f) => (f.id === fieldId ? replacement : f));

/**
 * Inserts a copy before the original. The copy is a new field (new id), so it has its own history. Its name is cut so
 * that name + " (copy)" fits the schema; at the field limit nothing is added.
 */
export function duplicateField(fields: Field[], fieldId: string): Field[] {
	const index = fields.findIndex((f) => f.id === fieldId);
	const original = fields[index];
	if (!original || fields.length >= MAX_FIELDS) return [...fields];
	const name = original.name.slice(0, MAX_FIELD_NAME - COPY_SUFFIX.length) + COPY_SUFFIX;
	const copy: Field = { ...original, id: crypto.randomUUID(), name };
	return [...fields.slice(0, index), copy, ...fields.slice(index)];
}

/** Swaps the field with its neighbour; at either end nothing changes. */
export function moveField(fields: Field[], fieldId: string, direction: "up" | "down"): Field[] {
	const from = fields.findIndex((f) => f.id === fieldId);
	const to = direction === "up" ? from - 1 : from + 1;
	const a = fields[from];
	const b = fields[to];
	if (!a || !b) return [...fields];
	const moved = [...fields];
	moved[from] = b;
	moved[to] = a;
	return moved;
}
