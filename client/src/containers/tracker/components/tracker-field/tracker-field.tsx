import type { ModalData, ModalMode } from "@/contexts/modal";
import type { Field } from "@/data/program-fields";

import Icon from "@/components/icon";

import { getFieldIcon } from "@/assets/icons/field-icons";

import "./tracker-field.scss";

export interface TrackerFieldProps {
	programId: string;
	field: Field;
	openModal: (modal: { mode: ModalMode; data: ModalData }) => void;
}

export const TrackerField = ({ programId, field, openModal }: TrackerFieldProps) => {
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
