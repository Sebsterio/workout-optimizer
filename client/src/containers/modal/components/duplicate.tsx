import { useId } from "react";

import type { EntryCell } from "@/containers/entry-modal/entry-modal";
import { fromLocalDate } from "@/utils/date";

// Duplicate's pick mode (D-1): a banner over the tracker while the next cell clicked becomes the destination
export const PickBanner = ({ onCancel }: { onCancel: () => void }) => (
	<div className="pick-banner" role="status">
		<span>Pick a day to copy to</span>
		<button type="button" className="button" onClick={onCancel}>
			Cancel
		</button>
	</div>
);

interface ReplaceConfirmProps {
	cell: EntryCell;
	onContinue: () => void;
	onCancel: () => void;
}

// The destination already holds an entry (D-3): Continue opens the copy, whose Save replaces it; Cancel leaves it be
export const ReplaceConfirm = ({ cell, onContinue, onCancel }: ReplaceConfirmProps) => {
	const titleId = useId();
	const textId = useId();
	return (
		<div className="modal">
			<div className="modal__bg" onClick={onCancel}></div>
			<div
				className="modal__card"
				role="alertdialog"
				aria-modal="true"
				aria-labelledby={titleId}
				aria-describedby={textId}
			>
				<h2 className="heading" id={titleId}>
					Replace the entry?
				</h2>
				<p id={textId}>
					{cell.target.name} on {fromLocalDate(cell.date).toDateString()} already has an entry.
					Saving the copy replaces it.
				</p>
				<div className="modal__actions">
					<button type="button" className="button" onClick={onCancel} autoFocus>
						Cancel
					</button>
					<button type="button" className="button" onClick={onContinue}>
						Continue
					</button>
				</div>
			</div>
		</div>
	);
};
