// The Entry modal's rules that don't need React (spec: tracker.md, M-4 to M-22; ADR 0032, "The entry"): the day rules,
// the lines' inputs and what Save writes from them, the notes' text, and the Delete toast's summary.
import type { Target } from "@/data/protocol-targets";
import type { EntryData, EntryLevel, Line } from "@workout-optimizer/shared";

import { fromLocalDate } from "@/utils/date";
import { truncate } from "@/utils/text";

/** An entry holds at most this many lines (M-4). */
export const MAX_LINES = 20;
/** Notes hold up to this many characters (M-3). */
export const MAX_NOTES = 1000;
/** A number value is whole, from 0 to this (M-4, P-27). */
export const MAX_VALUE = 999;
/** A custom level's intensity and recovery are whole, from 0 to these (M-15). */
export const MAX_INTENSITY = 10;
export const MAX_RECOVERY = 14;

/** The cell's day, from the device's local date: the day rules depend on it (M-6, M-8, M-12, M-13, D-4). */
export type Day = "past" | "today" | "future";
export const dayOf = (dateOffset: number): Day =>
	dateOffset < 0 ? "past" : dateOffset > 0 ? "future" : "today";

/** A level set now is done on a past day, planned on a future one, and as the switch says today (M-12, M-15). */
export const doneOn = (day: Day, logging: boolean): boolean =>
	day === "past" || (day === "today" && logging);

/** How a level button or a cell shows a level (M-11, T-6). */
export const levelState = (level: EntryLevel | null | undefined) =>
	level ? (level.done ? "done" : "planned") : null;

/**
 * What the modal opens on: the cell's entry, or the copy a Duplicate brings (D-2). A copy onto a future day turns its
 * logs into plans and a done level into a planned one (D-4); otherwise it keeps every state.
 */
export function openingEntry(
	entry: EntryData | undefined,
	template: EntryData | undefined,
	day: Day
): Pick<EntryData, "details" | "level" | "notes"> {
	const source = template ?? entry;
	if (!source) return { details: [], level: null };
	if (!template || day !== "future") return source;
	return {
		...source,
		details: source.details.map((line) => ({ ...line, done: false })),
		level: source.level && { ...source.level, done: false },
	};
}

/** Whether the entry holds nothing: no lines, no level and no notes. It is never stored (M-22). */
export const isEmptyEntry = (data: EntryData) =>
	!data.details.length && !data.level && !data.notes?.trim();

// ------------------------------------------------------------------------------------------------------------------
// Lines

type Metric = Target["metrics"][number];
/** An input's state: a number, a checkbox's tick, or undefined for an empty number box. */
export type Value = number | boolean | undefined;
export type Inputs = Record<string, Value>;

/** One line in the modal: its stored values, its inputs as they opened and as they are now, and its Done box. */
export interface Row {
	key: number;
	stored: Line["values"];
	opening: Inputs;
	inputs: Inputs;
	done: boolean;
}

// A stored value counts only if its type is the metric's: one of another type can't be shown, so it isn't kept
const storedValue = (metric: Metric, values: Line["values"]): Value => {
	const value = values[metric.id];
	return typeof value === (metric.type === "checkbox" ? "boolean" : "number") ? value : undefined;
};

// Rows are keyed in React state only: lines have no ids (ADR 0032)
let nextKey = 0;

/**
 * A stored line as the modal opens it: one input per current metric, with the line's value, or empty (a number) or
 * unticked (a checkbox) when the line has none (M-21). Values of removed metrics stay in `stored`, not shown.
 */
export function rowOf(target: Pick<Target, "metrics">, line: Line): Row {
	const opening: Inputs = Object.fromEntries(
		target.metrics.map((m) => [
			m.id,
			storedValue(m, line.values) ?? (m.type === "checkbox" ? false : undefined),
		])
	);
	return { key: nextKey++, stored: line.values, opening, inputs: opening, done: line.done };
}

/** A new line: the metrics' default values, ticked for a log and unticked for a plan (M-6). */
export const newRow = (target: Pick<Target, "metrics">, done: boolean): Row =>
	rowOf(target, { values: Object.fromEntries(target.metrics.map((m) => [m.id, m.default])), done });

/**
 * The line Save writes (M-21): only the current metrics' values. An input the user changed (its final state differs
 * from how it opened) writes its state, and an emptied number box nothing; an unchanged one keeps the stored value, if
 * any. So ticking and unticking a checkbox stores nothing, and the values of removed metrics go.
 */
export function lineOf(target: Pick<Target, "metrics">, row: Row): Line {
	const values: Line["values"] = {};
	for (const metric of target.metrics) {
		const input = row.inputs[metric.id];
		const value = input !== row.opening[metric.id] ? input : storedValue(metric, row.stored);
		if (value !== undefined) values[metric.id] = value;
	}
	return { values, done: row.done };
}

/** A number box's text as a value: whole, from 0 to `max`; undefined when the box is empty (M-4, M-15). */
export function toNumber(text: string, max: number): number | undefined {
	if (text.trim() === "") return undefined;
	const value = Math.round(Number(text));
	return Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : undefined;
}

// ------------------------------------------------------------------------------------------------------------------
// Notes

const LONE_SURROGATE = /\p{Surrogate}/gu; // in unicode mode a pair is one code point, so only a lone one matches

/**
 * The notes as typed or pasted, cut to 1000 characters (M-3). They keep line feeds and tabs and drop every other
 * control character and any lone surrogate, which the record's string rule refuses (ADR 0032), so Save can't fail on
 * them. A carriage return before a line feed goes; a lone one becomes a line feed.
 */
export function cleanNotes(text: string): string {
	let kept = "";
	for (const char of text.replace(/\r\n?/g, "\n").replace(LONE_SURROGATE, "")) {
		const code = char.charCodeAt(0);
		if (code >= 0x20 || code === 0x0a || code === 0x09) kept += char;
	}
	return truncate(kept, MAX_NOTES);
}

// ------------------------------------------------------------------------------------------------------------------
// Delete

const listOf = (parts: string[]) =>
	parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;

/** The Delete toast's text: which cell, and what its entry held (its lines, level and notes) (M-17). */
export function deletedSummary(target: Pick<Target, "name">, entry: EntryData): string {
	const parts: string[] = [];
	const lines = entry.details.length;
	if (lines) parts.push(`${lines} ${lines === 1 ? "line" : "lines"}`);
	if (entry.level) parts.push(`a ${levelState(entry.level)} level`);
	if (entry.notes) parts.push("notes");
	const day = fromLocalDate(entry.date).toDateString();
	return `Deleted ${target.name}, ${day}: ${listOf(parts)}.`;
}
