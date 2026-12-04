import React from "react";
import type { ReactElement } from "react";

import "./picker.scss";

export interface PickerItemProps {
	id: string;
	name: string;
	fallback?: string;
	background?: string;
	selected?: boolean;
	onSelect?: () => void;
}

export const PickerItem = ({
	id,
	name,
	fallback,
	background,
	selected,
	onSelect,
}: PickerItemProps) => {
	return (
		<li title={name}>
			<label
				className="picker__item"
				style={{
					backgroundColor: fallback,
					backgroundImage: background,
				}}
			>
				<input
					className="sr-only"
					type="radio"
					name="colors"
					value={id}
					checked={selected}
					onChange={onSelect}
				/>
				<span className="sr-only">{name}</span>
			</label>
		</li>
	);
};

interface PickerProps {
	children: ReactElement<PickerItemProps> | ReactElement<PickerItemProps>[];
	selectedId: string;
	onSelect: (id: string) => void;
}

export const Picker = ({ children, selectedId, onSelect: handleSelect }: PickerProps) => {
	// internal state, e.g. hover effects ...
	return (
		<ul className="picker">
			{React.Children.map(children, (child: ReactElement<PickerItemProps>) =>
				React.cloneElement(child, {
					selected: child.props.id === selectedId,
					onSelect: () => handleSelect(child.props.id),
				})
			)}
		</ul>
	);
};
