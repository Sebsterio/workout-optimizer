import type { DeletedEntry, ModalData, ModalMode } from "@/contexts/modal";
import type { PublicProtocol } from "@workout-optimizer/shared";
import { useEffect, useId } from "react";

import EntryModal from "@/containers/entry-modal";
import type { EntryCell } from "@/containers/entry-modal/entry-modal";
import { ProtocolPreview } from "@/containers/protocol-preview";
import ProtocolTargetMenu from "@/containers/protocol-target-menu";
import type { ProtocolTargetMenuData } from "@/containers/protocol-target-menu/protocol-target-menu.container";

import { DeletedToast, PickBanner, ReplaceConfirm } from "./components";

import "./modal.scss";

/*************************************************
 * Container for menus; state not persisted
 * Fills page (pos. fixed)
 * Content wrapper: centered, not scrollable
 * Content: no assumptions
 * Also shows, outside the dialog, Duplicate's pick banner and confirmation, and the Delete toast
 *************************************************/

// The dialog's name where the menu has no heading of its own to point at
const LABELS: Record<Exclude<ModalMode, "entry">, string> = {
	"protocol-target": "Target",
	protocol: "Protocol",
};

export interface ModalProps {
	mode: ModalMode | null;
	data: ModalData;
	isOpen: boolean;
	closeModal: () => void;
	picking: ModalData | null;
	confirming: ModalData | null;
	cancelPicking: () => void;
	confirmReplace: () => void;
	cancelReplace: () => void;
	deleted: DeletedEntry | null;
	undoDelete: (deleted: DeletedEntry) => void;
	dismissDeleted: () => void;
}

const Modal = ({
	mode,
	data,
	isOpen,
	closeModal,
	picking,
	confirming,
	cancelPicking,
	confirmReplace,
	cancelReplace,
	deleted,
	undoDelete,
	dismissDeleted,
}: ModalProps) => {
	const titleId = useId();

	// Escape cancels the pick mode, or the confirmation first if it shows (D-1, D-3)
	useEffect(() => {
		if (!picking) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key !== "Escape") return;
			if (confirming) cancelReplace();
			else cancelPicking();
		};
		document.addEventListener("keydown", onKey);
		return () => document.removeEventListener("keydown", onKey);
	}, [picking, confirming, cancelPicking, cancelReplace]);

	// The data differs by mode (ModalData is loose); each menu's data type is documented where it is declared, and the
	// code that opens the modal in that mode builds it, so the casts below only name what the mode guarantees.
	const name =
		mode === "entry"
			? { "aria-labelledby": titleId }
			: { "aria-label": mode ? LABELS[mode] : undefined };

	return (
		<>
			{isOpen && (
				<div className="modal">
					<div className="modal__bg" onClick={closeModal}></div>
					<div className="modal__card" role="dialog" aria-modal="true" {...name}>
						{mode === "entry" && (
							<EntryModal cellData={data as EntryCell} titleId={titleId} closeModal={closeModal} />
						)}
						{mode === "protocol-target" && (
							<ProtocolTargetMenu data={data as ProtocolTargetMenuData} closeModal={closeModal} />
						)}
						{mode === "protocol" && <ProtocolPreview protocol={data as PublicProtocol} />}
					</div>
				</div>
			)}

			{picking && !confirming && <PickBanner onCancel={cancelPicking} />}
			{confirming && (
				<ReplaceConfirm
					cell={confirming as EntryCell}
					onContinue={confirmReplace}
					onCancel={cancelReplace}
				/>
			)}
			{deleted && (
				<DeletedToast
					key={`${deleted.entry.date}:${deleted.entry.targetId}`}
					deleted={deleted}
					onUndo={() => undoDelete(deleted)}
					onDismiss={dismissDeleted}
				/>
			)}
		</>
	);
};

export default Modal;
