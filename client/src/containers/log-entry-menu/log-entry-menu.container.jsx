import { useReport } from "@/contexts/alert";
import { useModal } from "@/contexts/modal";
import { saveLogEntry } from "@/data/log";

import LogEntryMenu from "./log-entry-menu";

// `cellData` is { date, dateOffset, field, entry, template? } from the tracker cell (entry: what the cell holds now;
// template: the entry a "Duplicate" copies from). The menu saves through the data layer, one entry per field and date.
const LogEntryMenuContainer = ({ cellData, closeModal }) => {
	const { pickDate } = useModal();
	const report = useReport();
	const save = (data) => report(() => saveLogEntry(cellData.date, cellData.field.id, data));
	return (
		<LogEntryMenu
			cellData={cellData}
			saveEntry={(data) => save(data)}
			deleteEntry={() => save(null)}
			closeModal={closeModal}
			pickDate={pickDate}
		/>
	);
};

export default LogEntryMenuContainer;
