import type { Target } from "@/data/protocol-targets";
import type { EntryData, EntryLevel, Line } from "@workout-optimizer/shared";
import { useState } from "react";
import type { MouseEvent } from "react";

import { Button, Heading, Menu, Row, Separator, Stack, Text, TextInput } from "@/components";
import { fromLocalDate } from "@/utils/date";
import { truncate } from "@/utils/text";

import { DetailsSection, LevelsSection } from "./components";

// The sync accepts notes up to this long (shared/src/sync.ts)
const MAX_NOTES = 1000;

/** What a tracker cell hands to the menu: the cell's target and date, what it holds now, and the entry to copy from. */
export interface EntryCell {
	date: string;
	dateOffset: number;
	target: Target;
	entry?: EntryData;
	template?: EntryData;
}

/** The inputs' states by metric id; undefined is an empty number box. */
type Values = Record<string, number | boolean | undefined>;

// The metric inputs edit the entry's first line. They open on its stored values; a metric the line has no value for
// opens empty (a number) or unticked (a checkbox) (M-21). With no line, they open on the metrics' defaults.
const openingValues = (target: Target, first: Line | undefined): Values =>
	Object.fromEntries(
		target.metrics.map((m) => [
			m.id,
			first ? (first.values[m.id] ?? (m.type === "checkbox" ? false : undefined)) : m.default,
		])
	);

interface EntryModalProps {
	cellData: EntryCell;
	saveEntry: (data: EntryData) => void;
	deleteEntry: () => void;
	closeModal: () => void;
	pickDate: () => void;
}

const EntryModal = ({
	cellData: { date, target, dateOffset, entry, template },
	saveEntry,
	deleteEntry,
	closeModal,
	pickDate,
}: EntryModalProps) => {
	const { name, description } = target;
	const entryExists = !!entry;
	const source = template ?? entry;
	const isFuture = dateOffset > 0;
	// A copy onto a future day plans everything it holds; an entry opened as it is keeps its states
	const planCopy = !!template && isFuture;
	const lines = (source?.details ?? []).map((l) => (planCopy ? { ...l, done: false } : l));

	const [notes, setNotes] = useState(source?.notes ?? "");
	const [opening] = useState<Values>(() => openingValues(target, lines[0]));
	const [values, setValues] = useState<Values>(opening);
	// null is "no level". A level left untouched keeps its stored snapshot, its state included (M-21)
	const [level, setLevel] = useState<EntryLevel | null>(() =>
		source?.level && planCopy ? { ...source.level, done: false } : (source?.level ?? null)
	);

	// A level set from the modal is done on today or a past day, planned in the future
	const levelDone = !isFuture;
	// Custom levels have no id. Intensity 0 with no recovery is "no level", as the modal always showed it
	const setCustom = (intensity: number, recovery: number) =>
		setLevel(intensity === 0 && recovery === 0 ? null : { intensity, recovery, done: levelDone });

	// Save writes only the current metrics' values (M-21). The first line keeps its stored values for them, plus every
	// input whose final state differs from how it opened: a value the user never entered is never written. With no
	// lines, one is written only if an input changed; like a new line (M-6), it holds every input, defaults included.
	const buildDetails = (): Line[] => {
		const changed: Line["values"] = {};
		const all: Line["values"] = {};
		for (const m of target.metrics) {
			const value = values[m.id];
			if (value !== undefined) all[m.id] = value;
			if (value !== undefined && value !== opening[m.id]) changed[m.id] = value;
		}
		const [first, ...rest] = lines;
		if (!first) return Object.keys(changed).length ? [{ values: all, done: levelDone }] : [];
		const kept: Line["values"] = {};
		for (const m of target.metrics) {
			const stored = first.values[m.id];
			if (stored !== undefined) kept[m.id] = stored;
		}
		return [{ ...first, values: { ...kept, ...changed } }, ...rest];
	};

	// A level button passes its own snapshot and saves at once; "Save" keeps the level as it is
	const handleSubmit = (e: MouseEvent, tapped?: EntryLevel) => {
		e.preventDefault();
		const data: EntryData = {
			date,
			targetId: target.id,
			details: buildDetails(),
			level: tapped ?? level,
		};
		if (notes.trim()) data.notes = notes;
		saveEntry(data);
		closeModal();
	};

	const handleDelete = () => {
		deleteEntry();
		closeModal();
	};

	const menuHeader = (
		<Stack compact>
			<Heading>{entryExists ? "Edit Exercise" : "New Exercise"}</Heading>
			<Row even>
				<Text secondary>{name}</Text>
				<Text secondary>|</Text>
				<Text secondary>{fromLocalDate(date).toDateString()}</Text>
			</Row>
		</Stack>
	);

	const menuFooter = (
		<Row spread>
			<Button text="Delete" handler={handleDelete} disabled={!entryExists} />
			<Button text="Duplicate" handler={pickDate} disabled={!entryExists} />
			<Button text="Cancel" handler={closeModal} />
			<Button text="Save" handler={handleSubmit} />
		</Row>
	);

	return (
		<Menu header={menuHeader} footer={menuFooter}>
			<Stack compact>
				{description && (
					<Row>
						<Text size="small">{description}</Text>
					</Row>
				)}

				<Row stretch>
					{/* prettier-ignore */}
					<TextInput name="notes"	placeholder="Notes"	value={notes}	handler={(text) => setNotes(truncate(text, MAX_NOTES))}	/>
				</Row>

				{!!target.metrics.length && (
					<>
						<Separator text="Exercise details" />
						<DetailsSection {...{ target, values, setValues }} />
					</>
				)}

				<Separator text="Intensity and recovery" />

				<LevelsSection {...{ target, level, levelDone, setCustom, handleSubmit }} />
			</Stack>
		</Menu>
	);
};

export default EntryModal;
