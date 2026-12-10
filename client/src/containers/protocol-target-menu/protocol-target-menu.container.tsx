import type { Target } from "@/data/protocol-targets";
import { useProtocol } from "@/data/protocols";

import { useModifyProtocol } from "@/containers/protocol-menu/use-modify-protocol";

import ProtocolTargetMenu from "./protocol-target-menu";

// `data` is { protocolId, target }: the protocol is read live, so a save changes the protocol as it is now.
export interface ProtocolTargetMenuData {
	protocolId: string;
	target: Target;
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
			closeModal={closeModal}
			modifyProtocol={modifyProtocol}
		/>
	);
};

export default ProtocolTargetMenuContainer;
