import { useReport } from "@/contexts/alert";
import { useModal } from "@/contexts/modal";
import { saveEntry } from "@/data/entries";
import { isEmptyEntry } from "@/data/entry-utils";
import type { EntryData } from "@workout-optimizer/shared";

import EntryModal from "./entry-modal";
import type { EntryCell } from "./entry-modal";
import { deletedSummary } from "./entry-modal.utils";

// The modal saves through the data layer, one entry per target and date. Delete shows a toast that can undo it (M-17),
// and Duplicate saves the edits first, then copies what it saved (D-5).
const EntryModalContainer = ({
	cellData,
	titleId,
	closeModal,
}: {
	cellData: EntryCell;
	titleId?: string;
	closeModal: () => void;
}) => {
	const { startDuplicate, showDeleted } = useModal();
	const report = useReport();
	const { date, dateOffset, target, entry } = cellData;
	const write = (data: EntryData | null) => report(() => saveEntry(date, target.id, data));

	const deleteEntry = () => {
		write(null);
		if (entry) showDeleted({ entry, summary: deletedSummary(target, entry) });
	};

	// An entry emptied on screen has nothing to copy: saving it deletes it (M-22), and the modal closes like Save
	const duplicateEntry = (data: EntryData) => {
		write(data);
		if (isEmptyEntry(data)) closeModal();
		else startDuplicate({ date, dateOffset, target, entry: data });
	};

	return (
		<EntryModal
			cellData={cellData}
			titleId={titleId}
			saveEntry={write}
			deleteEntry={deleteEntry}
			duplicateEntry={duplicateEntry}
			closeModal={closeModal}
		/>
	);
};

export default EntryModalContainer;
