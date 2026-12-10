import type { Target } from "@/data/protocol-targets";
import type { EntryData, EntryLevel, Line } from "@workout-optimizer/shared";
import { useState } from "react";
import type { MouseEvent } from "react";

import { Button, Heading, Menu, Row, Separator, Stack, Text, TextInput } from "@/components";
import { fromLocalDate } from "@/utils/date";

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

type Values = Record<string, number | boolean>;

// The metric inputs edit the entry's first line: they open on its values, else on the metrics' defaults.
const startingValues = (target: Target, first: Line | undefined): Values =>
	Object.fromEntries(target.metrics.map((m) => [m.id, first?.values[m.id] ?? m.default]));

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
	const [values, setValues] = useState<Values>(() => startingValues(target, lines[0]));
	// null is "no level". A level left untouched keeps its stored snapshot, its state included (M-21)
	const [level, setLevel] = useState<EntryLevel | null>(() =>
		source?.level && planCopy ? { ...source.level, done: false } : (source?.level ?? null)
	);

	// A level set from the modal is done on today or a past day, planned in the future
	const levelDone = !isFuture;
	// Custom levels have no id. Intensity 0 with no recovery is "no level", as the modal always showed it
	const setCustom = (intensity: number, recovery: number) =>
		setLevel(intensity === 0 && recovery === 0 ? null : { intensity, recovery, done: levelDone });

	// The first line takes the inputs' values, the other lines stay. With no lines, one is written only if an input
	// differs from its default.
	const buildDetails = (): Line[] => {
		if (lines.length) return [{ ...lines[0], values }, ...lines.slice(1)];
		const changed = target.metrics.some((m) => values[m.id] !== m.default);
		return changed ? [{ values, done: levelDone }] : [];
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
					<TextInput name="notes"	placeholder="Notes"	value={notes}	handler={(text) => setNotes(text.slice(0, MAX_NOTES))}	/>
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
