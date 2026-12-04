import { Picker } from "@/components/picker";
import type { PickerItemProps } from "@/components/picker";

interface ColorPickerProps {
	items: Omit<PickerItemProps, "selected" | "onSelect">[];
	selectedId: string;
	onSelect: (id: string) => void;
}

export const ColorPicker = ({ items, selectedId, onSelect: handleSelect }: ColorPickerProps) => {
	return (
		<Picker selectedId={selectedId} onSelect={handleSelect}>
			{items.map((data, i) => (
				<Picker.Item {...data} key={i} />
			))}
		</Picker>
	);
};
