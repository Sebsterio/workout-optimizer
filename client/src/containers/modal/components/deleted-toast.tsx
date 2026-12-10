import type { DeletedEntry } from "@/contexts/modal";
import { useEffect } from "react";

/** How long the Delete toast stays unless dismissed (M-17). */
export const TOAST_MS = 10_000;

interface DeletedToastProps {
	deleted: DeletedEntry;
	onUndo: () => void;
	onDismiss: () => void;
}

// After Delete (M-17): what was deleted, with Undo, which writes the entry back, and Dismiss. It closes by itself.
export const DeletedToast = ({ deleted, onUndo, onDismiss }: DeletedToastProps) => {
	useEffect(() => {
		const timer = setTimeout(onDismiss, TOAST_MS);
		return () => clearTimeout(timer);
	}, [deleted, onDismiss]);

	return (
		<div className="toast" role="status">
			<p className="toast__text">{deleted.summary}</p>
			<div className="toast__actions">
				<button type="button" className="button" onClick={onUndo}>
					Undo
				</button>
				<button type="button" className="button" onClick={onDismiss}>
					Dismiss
				</button>
			</div>
		</div>
	);
};
