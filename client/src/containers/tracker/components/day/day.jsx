import { getRestLevel, restLookbackDays } from "@/data/log-utils";

import getDateInfo from "@/utils/date";

import { Column, Entry } from "../index";

// `byCell` holds the log entries on screen by id (`<date>:<fieldId>`), `byField` the same by field.
const Day = ({ fields, day, byCell, byField }) => {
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
