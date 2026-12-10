import { useReport } from "@/contexts/alert";
import { useModal } from "@/contexts/modal";
import { saveEntry } from "@/data/entries";
import type { EntryData } from "@workout-optimizer/shared";

import EntryModal from "./entry-modal";
import type { EntryCell } from "./entry-modal";

// `cellData` is { date, dateOffset, target, entry, template? } from the tracker cell (entry: what the cell holds now;
// template: the entry a "Duplicate" copies from). The menu saves through the data layer, one entry per target and date.
const EntryModalContainer = ({
	cellData,
	closeModal,
}: {
	cellData: EntryCell;
	closeModal: () => void;
}) => {
	const { pickDate } = useModal();
	const report = useReport();
	const save = (data: EntryData | null) =>
		report(() => saveEntry(cellData.date, cellData.target.id, data));
	return (
		<EntryModal
			cellData={cellData}
			saveEntry={(data) => save(data)}
			deleteEntry={() => save(null)}
			closeModal={closeModal}
			pickDate={pickDate}
		/>
	);
};

export default EntryModalContainer;
