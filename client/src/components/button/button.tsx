import type { MouseEventHandler, ReactNode } from "react";

import { getAttributesFromProps, getClassNamesFromProps } from "@/utils/component";

import "./button.scss";

interface ButtonProps {
	text?: string;
	children?: ReactNode;
	handler?: MouseEventHandler<HTMLButtonElement>;
	/** A data attribute: [name, value] renders `data-name="value"`. */
	data?: [string, string | number];
	active?: boolean;
	disabled?: boolean;
}

export const Button = (props: ButtonProps) => {
	const { text, children, handler, data } = props;

	const attributes: Record<string, unknown> = {
		onClick: handler,
		className: getClassNamesFromProps("button", props, ["active"]),
		...getAttributesFromProps(props, ["disabled"]),
	};

	if (data) attributes[`data-${data[0]}`] = data[1];

	return (
		<button {...attributes}>
			{text && text}
			{children && children}
		</button>
	);
};
