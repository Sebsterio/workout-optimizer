import { useReport } from "@/contexts/alert";
import { useModal } from "@/contexts/modal";
import type { DeletedEntry } from "@/contexts/modal";
import { saveEntry } from "@/data/entries";

import Modal from "./modal";

const ModalContainer = () => {
	const modal = useModal();
	const report = useReport();
	// Undo writes the deleted entry again, with a new stamp that wins like any later write (ADR 0032, M-17)
	const undoDelete = ({ entry }: DeletedEntry) => {
		report(() => saveEntry(entry.date, entry.targetId, entry));
		modal.dismissDeleted();
	};
	return (
		<Modal
			mode={modal.mode}
			data={modal.data}
			isOpen={modal.isOpen}
			closeModal={modal.closeModal}
			picking={modal.picking}
			confirming={modal.confirming}
			cancelPicking={modal.cancelPicking}
			confirmReplace={modal.confirmReplace}
			cancelReplace={modal.cancelReplace}
			deleted={modal.deleted}
			undoDelete={undoDelete}
			dismissDeleted={modal.dismissDeleted}
		/>
	);
};

export default ModalContainer;
