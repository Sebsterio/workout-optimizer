const getDateInfo = (sourceDate: string | number | Date, offset: number) => {
	const date = new Date(sourceDate);
	date.setDate(date.getDate() + offset);
	const dateStr = date.toDateString();
	const dateArr = dateStr.split(" ");
	const weekDay = dateArr[0];
	const monthDay = dateArr[2];

	return { dateStr, weekDay, monthDay, date: toLocalDate(date) };
};

export default getDateInfo;

/** The user's local calendar date as `YYYY-MM-DD` (a log entry's date; not UTC, not `toDateString()`). */
export const toLocalDate = (date: Date): string =>
	`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** Local midnight of a `YYYY-MM-DD` date. */
export const fromLocalDate = (localDate: string): Date => {
	const [year = 0, month = 1, day = 1] = localDate.split("-").map(Number);
	return new Date(year, month - 1, day);
};
