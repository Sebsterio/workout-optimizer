import { Icon } from "@/components";

import { FIELD_ICONS, iconKeys } from "@/assets/icons/field-icons";

import "./icon-picker.scss";

// `icon` is the field's icon key; the picker stores a key too
export const IconPicker = ({ icon, setIcon }) => {
	const getClass = (key) =>
		"icon-picker__icon" + (icon === key ? " icon-picker__icon--selected" : "");

	return (
		<div className="icon-picker">
			{iconKeys.map((key) => (
				<div key={key} className={getClass(key)} onClick={() => setIcon(key)}>
					<Icon {...FIELD_ICONS[key]} name={key} />
				</div>
			))}
		</div>
	);
};

export default IconPicker;
