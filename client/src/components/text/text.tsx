import type { ReactNode } from "react";

import { getClassNamesFromProps } from "@/utils/component";

import "./text.scss";

interface TextProps {
	children?: ReactNode;
	size?: string | number;
	secondary?: boolean;
	center?: boolean;
	right?: boolean;
}

export const Text = (props: TextProps) => {
	const { children } = props;

	const classes = getClassNamesFromProps("text", props, [
		["size", "value-only"], // get prop value, not name
		"secondary",
		"center",
		"right",
	]);

	return <p className={classes}>{children}</p>;
};

export default Text;
