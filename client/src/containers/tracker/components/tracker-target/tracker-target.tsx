import type { ModalData, ModalMode } from "@/contexts/modal";
import type { Target } from "@/data/protocol-targets";

import Icon from "@/components/icon";

import { getTargetIcon } from "@/assets/icons/target-icons";

import "./tracker-target.scss";

export interface TrackerTargetProps {
	protocolId: string;
	target: Target;
	openModal: (modal: { mode: ModalMode; data: ModalData }) => void;
}

export const TrackerTarget = ({ protocolId, target, openModal }: TrackerTargetProps) => {
	const { icon, name } = target;

	let nameClass = "tracker-target__name";
	if (icon) nameClass += " tracker-target__name--small";

	return (
		<div
			className="tracker-target"
			onClick={() => openModal({ mode: "protocol-target", data: { protocolId, target } })}
		>
			{icon && (
				<div className="tracker-target__icon">
					<Icon {...getTargetIcon(icon)} />
				</div>
			)}

			<div className={nameClass}>{name}</div>
		</div>
	);
};

export default TrackerTarget;
