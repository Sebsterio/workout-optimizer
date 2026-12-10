import { useEffect, useId } from "react";
import type { ReactNode } from "react";

export interface AskChoice {
	label: string;
	onChoose: () => void;
}

interface AskDialogProps {
	title: string;
	children: ReactNode;
	/** The choices besides Cancel, in order. */
	choices: AskChoice[];
	onCancel: () => void;
}

/**
 * A confirmation over the page (`role=alertdialog`): a question, Cancel first and focused, then the choices. Escape and a
 * click outside cancel. Used by Duplicate (D-3) and the protocol and target deletes (P-6, P-21).
 */
export const AskDialog = ({ title, children, choices, onCancel }: AskDialogProps) => {
	const titleId = useId();
	const textId = useId();

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") onCancel();
		};
		document.addEventListener("keydown", onKey);
		return () => document.removeEventListener("keydown", onKey);
	}, [onCancel]);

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
					{title}
				</h2>
				<div id={textId}>{children}</div>
				<div className="modal__actions">
					<button type="button" className="button" onClick={onCancel} autoFocus>
						Cancel
					</button>
					{choices.map(({ label, onChoose }) => (
						<button key={label} type="button" className="button" onClick={onChoose}>
							{label}
						</button>
					))}
				</div>
			</div>
		</div>
	);
};
