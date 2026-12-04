import { useLogEntries } from "@/data/log";
import { useCurrentProgram } from "@/data/programs";
import type { LogEntryData } from "@workout-optimizer/shared";
import { useEffect, useMemo, useRef, useState } from "react";

import getDateInfo from "@/utils/date";

import { Day, Side, TrackerTable } from "./components";

// No rest lasts longer than this (the sync's limit), so entries this far before the first day are enough to show
// every rest that reaches into the table.
const MAX_REST_DAYS = 14;

const TrackerPage = ({ cellSize }: { cellSize: number }) => {
	const [cols, setCols] = useState(0); // N of cols loaded
	const [firstDayRendered, setFirstDayRendered] = useState(0); // leftmost col

	const tableRef = useRef<HTMLDivElement>(null);

	// Put "today" col in the middle
	const centerTable = (cols: number) => {
		const pastCols = (cols - 1) / 2;
		setFirstDayRendered(-pastCols);
	};

	useEffect(() => {
		// TODO: set in Options
		document.documentElement.style.setProperty("--cell-size", cellSize + "px");

		const table = tableRef.current;
		if (!table) return;

		// Render enough columns to overflow table
		// NOTE: don't extract (useEffect warning)
		const fillTable = () => {
			let cols = Math.ceil(table.offsetWidth / cellSize) + 2;
			if (cols % 2 === 0) cols++;

			setCols(cols);
			return cols;
		};

		const cols = fillTable();
		centerTable(cols);

		window.addEventListener("resize", fillTable);
		return () => window.removeEventListener("resize", fillTable);
	}, [cellSize]);

	// The program and the log entries of the days on screen (and the days before them, for the rest display), read
	// from the local database; a write there updates the table.
	const program = useCurrentProgram();
	const fromDate = getDateInfo(new Date(), firstDayRendered - MAX_REST_DAYS).date;
	const toDate = getDateInfo(new Date(), firstDayRendered + Math.max(cols, 1) - 1).date;
	const loaded = useLogEntries(fromDate, toDate);
	// While the range changes (scrolling) keep showing the last result instead of an empty table
	const lastLoaded = useRef<LogEntryData[]>([]);
	if (loaded) lastLoaded.current = loaded;
	const entries = loaded ?? lastLoaded.current;

	const byCell = useMemo(
		() => new Map(entries.map((e) => [`${e.date}:${e.fieldId}`, e])),
		[entries]
	);
	const byField = useMemo(() => {
		const map = new Map<string, LogEntryData[]>();
		for (const entry of entries) map.set(entry.fieldId, [...(map.get(entry.fieldId) ?? []), entry]);
		return map;
	}, [entries]);

	const fields = program?.fields ?? [];

	return (
		<TrackerTable
			tableRef={tableRef}
			setFirstDayRendered={setFirstDayRendered}
			cellSize={cellSize}
			sideColumn={<Side program={program} />}
		>
			{Array.from({ length: cols }, (_, i) => firstDayRendered + i).map((dateOffset) => (
				<Day day={dateOffset} key={dateOffset} fields={fields} byCell={byCell} byField={byField} />
			))}
		</TrackerTable>
	);
};

export default TrackerPage;
