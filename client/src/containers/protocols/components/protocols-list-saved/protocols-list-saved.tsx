import type { SavedProtocol } from "@/data/protocols";

import { Stack } from "@/components";

import { ProtocolSnippet } from "../index";

interface ProtocolsListSavedProps {
	protocols: SavedProtocol[];
	editProtocol: (protocol: SavedProtocol) => void;
}

const ProtocolsList = ({ protocols, editProtocol }: ProtocolsListSavedProps) => {
	return (
		<Stack compact>
			{protocols.map((protocol) => (
				<ProtocolSnippet
					key={protocol.id}
					protocol={protocol}
					protocolsLength={protocols.length}
					open={() => editProtocol(protocol)}
				/>
			))}
		</Stack>
	);
};

export default ProtocolsList;
