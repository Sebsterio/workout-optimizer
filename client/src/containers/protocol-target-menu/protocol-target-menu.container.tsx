import type { Target } from "@/data/protocol-targets";
import { useProtocol } from "@/data/protocols";

import { useModifyProtocol } from "@/containers/protocol-menu/use-modify-protocol";

import ProtocolTargetMenu from "./protocol-target-menu";

// `data` is { protocolId, target, isNew? }: the protocol is read live, so a save changes the protocol as it is now.
export interface ProtocolTargetMenuData {
	protocolId: string;
	target: Target;
	/** A blank target from Add target: Save adds it at the end, Cancel discards it (P-17). */
	isNew?: boolean;
}

interface ProtocolTargetMenuContainerProps {
	data: ProtocolTargetMenuData;
	closeModal: () => void;
}

const ProtocolTargetMenuContainer = ({ data, closeModal }: ProtocolTargetMenuContainerProps) => {
	const modifyProtocol = useModifyProtocol();
	const protocol = useProtocol(data.protocolId);
	if (!protocol) return null;
	return (
		<ProtocolTargetMenu
			protocol={protocol}
			target={data.target}
			isNew={!!data.isNew}
			closeModal={closeModal}
			modifyProtocol={modifyProtocol}
		/>
	);
};

export default ProtocolTargetMenuContainer;
