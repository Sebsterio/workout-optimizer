import type { ModalData, ModalMode } from "@/contexts/modal";
import type { PublicProgram } from "@workout-optimizer/shared";

import LogEntryMenu from "@/containers/log-entry-menu";
import type { LogEntryCell } from "@/containers/log-entry-menu/log-entry-menu";
import ProgramFieldMenu from "@/containers/program-field-menu";
import type { ProgramFieldMenuData } from "@/containers/program-field-menu/program-field-menu.container";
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

	// The data differs by mode (ModalData is loose); each menu's data type is documented where it is declared, and the
	// code that opens the modal in that mode builds it, so the casts below only name what the mode guarantees.

	return (
		<div className="modal">
			<div className="modal__bg" onClick={closeModal}></div>
			<div className="modal__card">
				{mode === "log-entry" && (
					<LogEntryMenu cellData={data as LogEntryCell} closeModal={closeModal} />
				)}
				{mode === "program-field" && (
					<ProgramFieldMenu data={data as ProgramFieldMenuData} closeModal={closeModal} />
				)}
				{mode === "program" && <ProgramPreview program={data as PublicProgram} />}
			</div>
		</div>
	);
};

export default Modal;
