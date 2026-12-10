// Pure helpers the tracker needs, on the record model: an entry has one value per metric, keyed by the metric's id.
import type { EntryData } from "@workout-optimizer/shared";

import { fromLocalDate, toLocalDate } from "@/utils/date";

import type { Target } from "./protocol-targets.ts";

/** How many days back the recovery display looks: the longest recovery of the target's levels or of its entries. */
export const recoveryTailDays = (target: Pick<Target, "levels">, entries: EntryData[]): number =>
	Math.max(0, ...target.levels.map((l) => l.recovery), ...entries.map((e) => e.recovery));

export interface RecoveryLevel {
	/** Days of recovery left today. */
	today: number;
	/** The recovery the entry that causes it asked for. */
	initial: number;
}

/**
 * The recovery left on `date` after one target's entries. An entry `i` days back (1..lookbackDays) with recovery r leaves
 * r - i + 1 days. The largest wins; the most recent entry wins a tie. Null when no day leaves any recovery.
 */
export function getRecoveryLevel(
	date: string,
	entries: EntryData[],
	lookbackDays: number
): RecoveryLevel | null {
	const recoveryByDate = new Map(entries.map((e) => [e.date, e.recovery]));
	let level: RecoveryLevel | null = null;
	for (let daysBack = 1; daysBack <= lookbackDays; daysBack++) {
		const day = fromLocalDate(date);
		day.setDate(day.getDate() - daysBack);
		const recovery = recoveryByDate.get(toLocalDate(day));
		if (recovery === undefined) continue;
		const today = recovery - daysBack + 1;
		if (today > (level?.today ?? 0)) level = { today, initial: recovery };
	}
	return level;
}

/** By the target's checkbox metrics: all ticked is "done" (also with no checkbox), some "partial", none "planned". */
export function getCompletion(
	entry: EntryData | null | undefined,
	target: Pick<Target, "metrics">
): "done" | "partial" | "planned" | null {
	if (!entry) return null;
	const checkboxes = target.metrics.filter((p) => p.type === "checkbox");
	const ticked = checkboxes.filter((p) => entry.params[p.id] === true);
	if (ticked.length === checkboxes.length) return "done";
	return ticked.length > 0 ? "partial" : "planned";
}

/** The entry's values in the target's metric order, without the "done" metric: "3-10-20", checkboxes as Y or N. */
export const getDetailsString = (entry: EntryData, target: Pick<Target, "metrics">): string =>
	target.metrics
		.filter((p) => p.id in entry.params && p.label !== "done")
		.map((p) => entry.params[p.id])
		.map((value) => (value === true ? "Y" : value === false ? "N" : String(value)))
		.join("-");
