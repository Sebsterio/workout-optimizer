import type { Target } from "@/data/protocol-targets";
import type { EntryData } from "@workout-optimizer/shared";
import { useState } from "react";
import type { MouseEvent } from "react";

import { Button, Heading, Menu, Row, Separator, Stack, Text, TextInput } from "@/components";
import { fromLocalDate } from "@/utils/date";

import { DetailsSection, LevelsSection } from "./components";

// The value a metric starts with: the entry's (or the template's) own, else the target's default. A "done" box starts
// ticked on a day that has begun (logging it) and unticked in the future (planning it).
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

const startingValue = (
	metric: Target["metrics"][number],
	source: EntryData | undefined,
	isFuture: boolean
): number | boolean => {
	if (metric.label === "done") return isFuture ? false : (source?.params[metric.id] ?? true);
	return source?.params[metric.id] ?? metric.default ?? (metric.type === "checkbox" ? false : 0);
};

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

	const [notes, setNotes] = useState(source?.notes ?? "");
	const [values, setValues] = useState<Values>(() =>
		Object.fromEntries(target.metrics.map((p) => [p.id, startingValue(p, source, isFuture)]))
	);
	const [intensity, setIntensity] = useState(source?.intensity ?? 0);
	const [recovery, setRecovery] = useState(source?.recovery ?? 0);

	// Level buttons pass their own intensity and recovery and save at once; "Save" keeps the custom values
	const handleSubmit = (e: MouseEvent, newIntensity?: number, newRecovery?: number) => {
		e.preventDefault();
		const data: EntryData = {
			date,
			targetId: target.id,
			intensity: newIntensity !== undefined && newIntensity >= 0 ? newIntensity : intensity,
			recovery: newRecovery !== undefined && newRecovery >= 0 ? newRecovery : recovery,
			params: values,
		};
		if (notes.length) data.notes = notes;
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
						<DetailsSection {...{ target, values, isFuture, setValues }} />
					</>
				)}

				<Separator text="Intensity and recovery" />

				<LevelsSection
					{...{ target, intensity, recovery, setIntensity, setRecovery, handleSubmit }}
				/>
			</Stack>
		</Menu>
	);
};

export default EntryModal;
