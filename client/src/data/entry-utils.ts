// Pure helpers the tracker needs, on the entry model (ADR 0032): the recovery tail reads the entry's level snapshot
// (M-21), never the protocol's levels.
import type { EntryData, Line } from "@workout-optimizer/shared";

import { fromLocalDate, toLocalDate } from "@/utils/date";

import type { Target } from "./protocol-targets.ts";

/** How many days back the recovery display looks: the longest recovery of the target's levels or of its entries' levels. */
export const recoveryTailDays = (target: Pick<Target, "levels">, entries: EntryData[]): number =>
	Math.max(
		0,
		...target.levels.map((l) => l.recovery),
		...entries.map((e) => e.level?.recovery ?? 0)
	);

export interface RecoveryLevel {
	/** Days of recovery left today. */
	today: number;
	/** The recovery the level that casts it asked for. */
	initial: number;
	/** The casting level is done (true) or planned (false) (M-11). */
	done: boolean;
}

/**
 * The tail one target's entries cast on `date` (T-7, T-9). An entry `i` days back (1..lookbackDays) with a level of
 * recovery r leaves r - i + 1 days. A done tail beats a planned one; within the same state the most days left wins, and
 * the most recent entry wins a tie. An entry with no level casts nothing. Null when the entry on `date` has a level of
 * its own, or when no day leaves any recovery.
 */
export function getRecoveryLevel(
	date: string,
	entries: EntryData[],
	lookbackDays: number
): RecoveryLevel | null {
	const levelByDate = new Map(entries.map((e) => [e.date, e.level]));
	if (levelByDate.get(date)) return null;
	let best: RecoveryLevel | null = null;
	for (let daysBack = 1; daysBack <= lookbackDays; daysBack++) {
		const day = fromLocalDate(date);
		day.setDate(day.getDate() - daysBack);
		const level = levelByDate.get(toLocalDate(day));
		if (!level) continue;
		const today = level.recovery - daysBack + 1;
		if (today <= 0) continue;
		const wins =
			!best || (level.done && !best.done) || (level.done === best.done && today > best.today);
		if (wins) best = { today, initial: level.recovery, done: level.done };
	}
	return best;
}

/**
 * One line's text in the cell (T-8): the values of the target's current metrics in the metric order, joined with "-",
 * checkboxes as Y or N ("3-10-Y"). A value of a removed metric isn't shown (M-21). A missing value is skipped.
 */
export const formatLine = (line: Line, target: Pick<Target, "metrics">): string =>
	target.metrics
		.filter((m) => m.id in line.values)
		.map((m) => line.values[m.id])
		.map((value) => (value === true ? "Y" : value === false ? "N" : String(value)))
		.join("-");

/**
 * The cell's completion class. With a level: by the level's state, "done" or "planned". With none: by the lines, all
 * done is "done", some "partial", none "planned". Null when the entry has neither.
 */
export function getCompletion(
	entry: EntryData | null | undefined
): "done" | "partial" | "planned" | null {
	if (!entry) return null;
	if (entry.level) return entry.level.done ? "done" : "planned";
	if (!entry.details.length) return null;
	const done = entry.details.filter((l) => l.done).length;
	if (done === entry.details.length) return "done";
	return done > 0 ? "partial" : "planned";
}
