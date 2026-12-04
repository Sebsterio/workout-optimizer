// Pure helpers the tracker needs, on the record model: a log entry has one value per param, keyed by the param's id.
import type { LogEntryData } from "@workout-optimizer/shared";

import { fromLocalDate, toLocalDate } from "@/utils/date";

import type { Field } from "./program-fields.ts";

/** How many days back the rest display looks: the longest rest of the field's levels or of its entries. */
export const restLookbackDays = (field: Pick<Field, "levels">, entries: LogEntryData[]): number =>
	Math.max(0, ...field.levels.map((l) => l.rest), ...entries.map((e) => e.rest));

export interface RestLevel {
	/** Days of rest left today. */
	today: number;
	/** The rest the entry that causes it asked for. */
	initial: number;
}

/**
 * The rest left on `date` after one field's entries. An entry `i` days back (1..lookbackDays) with rest r leaves
 * r - i + 1 days. The largest wins; the most recent entry wins a tie. Null when no day leaves any rest.
 */
export function getRestLevel(
	date: string,
	entries: LogEntryData[],
	lookbackDays: number
): RestLevel | null {
	const restByDate = new Map(entries.map((e) => [e.date, e.rest]));
	let level: RestLevel | null = null;
	for (let daysBack = 1; daysBack <= lookbackDays; daysBack++) {
		const day = fromLocalDate(date);
		day.setDate(day.getDate() - daysBack);
		const rest = restByDate.get(toLocalDate(day));
		if (rest === undefined) continue;
		const today = rest - daysBack + 1;
		if (today > (level?.today ?? 0)) level = { today, initial: rest };
	}
	return level;
}

/** By the field's checkbox params: all ticked is "done" (also with no checkbox), some "partial", none "planned". */
export function getCompletion(
	entry: LogEntryData | null | undefined,
	field: Pick<Field, "params">
): "done" | "partial" | "planned" | null {
	if (!entry) return null;
	const checkboxes = field.params.filter((p) => p.type === "checkbox");
	const ticked = checkboxes.filter((p) => entry.params[p.id] === true);
	if (ticked.length === checkboxes.length) return "done";
	return ticked.length > 0 ? "partial" : "planned";
}

/** The entry's values in the field's param order, without the "done" param: "3-10-20", checkboxes as Y or N. */
export const getDetailsString = (entry: LogEntryData, field: Pick<Field, "params">): string =>
	field.params
		.filter((p) => p.id in entry.params && p.label !== "done")
		.map((p) => entry.params[p.id])
		.map((value) => (value === true ? "Y" : value === false ? "N" : String(value)))
		.join("-");
