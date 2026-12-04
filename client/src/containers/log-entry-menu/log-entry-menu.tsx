import type { Field } from "@/data/program-fields";
import type { LogEntryData } from "@workout-optimizer/shared";
import { useState } from "react";
import type { MouseEvent } from "react";

import { Button, Heading, Menu, Row, Separator, Stack, Text, TextInput } from "@/components";
import { fromLocalDate } from "@/utils/date";

import { DetailsSection, LevelsSection } from "./components";

// The value a param starts with: the entry's (or the template's) own, else the field's default. A "done" box starts
// ticked on a day that has begun (logging it) and unticked in the future (planning it).
// The sync accepts notes up to this long (shared/src/sync.ts)
const MAX_NOTES = 1000;

/** What a tracker cell hands to the menu: the cell's field and date, what it holds now, and the entry to copy from. */
export interface LogEntryCell {
	date: string;
	dateOffset: number;
	field: Field;
	entry?: LogEntryData;
	template?: LogEntryData;
}

type Values = Record<string, number | boolean>;

const startingValue = (
	param: Field["params"][number],
	source: LogEntryData | undefined,
	isFuture: boolean
): number | boolean => {
	if (param.label === "done") return isFuture ? false : (source?.params[param.id] ?? true);
	return source?.params[param.id] ?? param.default ?? (param.type === "checkbox" ? false : 0);
};

interface LogEntryMenuProps {
	cellData: LogEntryCell;
	saveEntry: (data: LogEntryData) => void;
	deleteEntry: () => void;
	closeModal: () => void;
	pickDate: () => void;
}

const LogEntryMenu = ({
	cellData: { date, field, dateOffset, entry, template },
	saveEntry,
	deleteEntry,
	closeModal,
	pickDate,
}: LogEntryMenuProps) => {
	const { name, description } = field;
	const entryExists = !!entry;
	const source = template ?? entry;
	const isFuture = dateOffset > 0;

	const [notes, setNotes] = useState(source?.notes ?? "");
	const [values, setValues] = useState<Values>(() =>
		Object.fromEntries(field.params.map((p) => [p.id, startingValue(p, source, isFuture)]))
	);
	const [intensity, setIntensity] = useState(source?.intensity ?? 0);
	const [rest, setRest] = useState(source?.rest ?? 0);

	// Level buttons pass their own intensity and rest and save at once; "Save" keeps the custom values
	const handleSubmit = (e: MouseEvent, newIntensity?: number, newRest?: number) => {
		e.preventDefault();
		const data: LogEntryData = {
			date,
			fieldId: field.id,
			intensity: newIntensity !== undefined && newIntensity >= 0 ? newIntensity : intensity,
			rest: newRest !== undefined && newRest >= 0 ? newRest : rest,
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

				{!!field.params.length && (
					<>
						<Separator text="Exercise details" />
						<DetailsSection {...{ field, values, isFuture, setValues }} />
					</>
				)}

				<Separator text="Intensity and rest" />

				<LevelsSection {...{ field, intensity, rest, setIntensity, setRest, handleSubmit }} />
			</Stack>
		</Menu>
	);
};

export default LogEntryMenu;
