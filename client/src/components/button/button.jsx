import { getAttributesFromProps, getClassNamesFromProps } from "@/utils/component";

import "./button.scss";

export const Button = (props) => {
	const { text, children, handler, data } = props;

	const attributes = {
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
