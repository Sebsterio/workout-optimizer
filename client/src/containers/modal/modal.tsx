import type { ModalData, ModalMode } from "@/contexts/modal";
import type { PublicProtocol } from "@workout-optimizer/shared";

import EntryModal from "@/containers/entry-modal";
import type { EntryCell } from "@/containers/entry-modal/entry-modal";
import { ProtocolPreview } from "@/containers/protocol-preview";
import ProtocolTargetMenu from "@/containers/protocol-target-menu";
import type { ProtocolTargetMenuData } from "@/containers/protocol-target-menu/protocol-target-menu.container";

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
				{mode === "entry" && <EntryModal cellData={data as EntryCell} closeModal={closeModal} />}
				{mode === "protocol-target" && (
					<ProtocolTargetMenu data={data as ProtocolTargetMenuData} closeModal={closeModal} />
				)}
				{mode === "protocol" && <ProtocolPreview protocol={data as PublicProtocol} />}
			</div>
		</div>
	);
};

export default Modal;
