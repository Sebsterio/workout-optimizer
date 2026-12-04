import Icon from "@/components/icon";

import { getFieldIcon } from "@/assets/icons/field-icons";

import "./tracker-field.scss";

export const TrackerField = ({ programId, field, openModal }) => {
	const { icon, name } = field;

	let nameClass = "tracker-field__name";
	if (icon) nameClass += " tracker-field__name--small";

	return (
		<div
			className="tracker-field"
			onClick={() => openModal({ mode: "program-field", data: { programId, field } })}
		>
			{icon && (
				<div className="tracker-field__icon">
					<Icon {...getFieldIcon(icon)} />
				</div>
			)}

			<div className={nameClass}>{name}</div>
		</div>
	);
};

export default TrackerField;
