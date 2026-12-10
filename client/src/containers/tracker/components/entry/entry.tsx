import type { ModalData, ModalMode } from "@/contexts/modal";
import { formatLine } from "@/data/entry-utils";
import type { RecoveryLevel } from "@/data/entry-utils";
import type { CSSProperties } from "react";

import type { EntryCell } from "@/containers/entry-modal/entry-modal";
import { levelState } from "@/containers/entry-modal/entry-modal.utils";

import { getIntensity, getRecoveryLevelStyles } from "./entry.utils";

import "./entry.scss";

/** A cell shows at most this many lines of text, then "…" (T-8). */
const MAX_SHOWN_LINES = 3;

export interface EntryProps extends Omit<EntryCell, "template"> {
	recoveryLevel: RecoveryLevel | null;
	openModal: (modal: { mode: ModalMode; data: ModalData }) => void;
	isPickingDate: boolean;
	datePicked: (cell: ModalData) => void;
}

// One cell of the tracker (T-6 to T-9). Its markers: `data-level` (planned or done) and `data-intensity` (the level
// snapshot's) on a cell with a level, `data-tail` (planned or done) on a cell a recovery tail shades, and `data-line`
// (log or plan) on each line of text. Everything is drawn from the entry's own snapshot, never from the protocol (M-21).
const Entry = ({
	date,
	dateOffset,
	target,
	entry,
	recoveryLevel,
	openModal,
	isPickingDate,
	datePicked,
}: EntryProps) => {
	const level = entry?.level ?? null;
	const state = levelState(level);
	// A cell with its own level shows no tail (T-9)
	const tail = level ? null : recoveryLevel;

	const handleClick = () => {
		if (isPickingDate) datePicked({ date, dateOffset, target, entry });
		else openModal({ mode: "entry", data: { date, dateOffset, target, entry } });
	};

	let entryClass = "entry";
	let entryStyles: CSSProperties = {};
	if (isPickingDate) entryClass += " entry--selecting";
	if (state) entryClass += ` entry--activity entry--${state}`;
	else if (tail) {
		entryClass += ` entry--recovery entry--recovery-${tail.done ? "done" : "planned"}`;
		entryStyles = getRecoveryLevelStyles(tail);
	}

	// One text line per line, a log or a plan; a target with no metrics shows none (T-8)
	const lines = (entry?.details ?? [])
		.map((line) => ({ text: formatLine(line, target), kind: line.done ? "log" : "plan" }))
		.filter((line) => line.text);

	return (
		<div
			className={entryClass}
			style={entryStyles}
			onClick={handleClick}
			data-level={state ?? undefined}
			data-intensity={level?.intensity}
			data-tail={tail ? (tail.done ? "done" : "planned") : undefined}
		>
			{/* Intensity marker */}
			{level && (
				<div
					className={`entry__exercise entry__exercise--intensity-${getIntensity(level.intensity)}`}
				/>
			)}

			{lines.length > 0 && (
				<div className="entry__details">
					{lines.slice(0, MAX_SHOWN_LINES).map((line, i) => (
						<div key={i} className={`entry__line entry__line--${line.kind}`} data-line={line.kind}>
							{line.text}
						</div>
					))}
					{lines.length > MAX_SHOWN_LINES && <div className="entry__line">…</div>}
				</div>
			)}
		</div>
	);
};

export default Entry;
