import type { ModalData, ModalMode } from "@/contexts/modal";

import LogEntryMenu from "@/containers/log-entry-menu";
import ProgramFieldMenu from "@/containers/program-field-menu";
import { ProgramPreview } from "@/containers/program-preview";

import "./modal.scss";

/*************************************************
 * Container for menus; state not persisted
 * Fills page (pos. fixed)
 * Content wrapper: centered, not scrollable
 * Content: no assumptions
 *************************************************/

interface ModalProps {
	mode: ModalMode | null;
	data: ModalData;
	isOpen: boolean;
	closeModal: () => void;
}

const Modal = ({ mode, data, isOpen, closeModal }: ModalProps) => {
	if (!isOpen) return null;

	return (
		<div className="modal">
			<div className="modal__bg" onClick={closeModal}></div>
			<div className="modal__card">
				{mode === "log-entry" && <LogEntryMenu cellData={data} closeModal={closeModal} />}
				{mode === "program-field" && <ProgramFieldMenu data={data} closeModal={closeModal} />}
				{mode === "program" && <ProgramPreview program={data} />}
			</div>
		</div>
	);
};

export default Modal;
