import type { ReactNode } from "react";

import "./stack.scss";

/****************************************************
 * Content: column with an even gap between children
 ****************************************************/

interface StackProps {
	children?: ReactNode;
	compact?: boolean;
}

export const Stack = ({ children, compact }: StackProps) => {
	let classes = "stack";
	if (compact) classes += " stack--compact";

	return <div className={classes}>{children}</div>;
};
