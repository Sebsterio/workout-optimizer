import { getRestLevel, restLookbackDays } from "@/data/log-utils";
import type { Field } from "@/data/program-fields";
import type { LogEntryData } from "@workout-optimizer/shared";

import getDateInfo from "@/utils/date";

import { Column, Entry } from "../index";

// `byCell` holds the log entries on screen by id (`<date>:<fieldId>`), `byField` the same by field.
interface DayProps {
	fields: Field[];
	/** Days from today. */
	day: number;
	byCell: Map<string, LogEntryData>;
	byField: Map<string, LogEntryData[]>;
}

const Day = ({ fields, day, byCell, byField }: DayProps) => {
	const { weekDay, monthDay, date } = getDateInfo(new Date(), day);

	return (
		<Column
			isToday={day === 0}
			head={[weekDay, monthDay]}
			body={fields.map((field) => {
				const fieldEntries = byField.get(field.id) ?? [];
				const entry = byCell.get(`${date}:${field.id}`);
				return (
					<Entry
						key={field.id}
						dateOffset={day}
						date={date}
						field={field}
						entry={entry}
						restLevel={
							entry ? null : getRestLevel(date, fieldEntries, restLookbackDays(field, fieldEntries))
						}
					/>
				);
			})}
		/>
	);
};

export default Day;
