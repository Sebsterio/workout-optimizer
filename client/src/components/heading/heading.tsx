import type { ReactNode } from "react";

import "./heading.scss";

interface HeadingProps {
	children?: ReactNode;
	text?: string;
	small?: boolean;
}

export const Heading = ({ children, text, small }: HeadingProps) => {
	let classes = "heading";
	if (small) classes += " heading--small";

	return (
		<h2 className={classes}>
			{text}
			{children}
		</h2>
	);
};

export default Heading;
