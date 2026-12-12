import { useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";

import "./fieldset.scss";

/*************************************************
 * Disables every input and button inside it at once, and has no look of its own
 * A control that gets disabled loses the focus; it gets it back when the fieldset is enabled again
 *************************************************/

interface FieldsetProps {
	disabled: boolean;
	children?: ReactNode;
}

export const Fieldset = ({ disabled, children }: FieldsetProps) => {
	const focused = useRef<Element | null>(null);

	useLayoutEffect(() => {
		if (disabled) {
			focused.current = document.activeElement;
			return;
		}
		// Only when nothing else took the focus meanwhile
		if (focused.current instanceof HTMLElement && document.activeElement === document.body)
			focused.current.focus();
		focused.current = null;
	}, [disabled]);

	return (
		<fieldset className="fieldset" disabled={disabled}>
			{children}
		</fieldset>
	);
};
