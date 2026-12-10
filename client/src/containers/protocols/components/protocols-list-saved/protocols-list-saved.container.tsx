import { useProtocols } from "@/data/protocols";
import type { SavedProtocol } from "@/data/protocols";

import ProtocolsListSaved from "./protocols-list-saved";

const ProtocolsListSavedContainer = (props: {
	editProtocol: (protocol: SavedProtocol) => void;
}) => {
	const protocols = useProtocols();
	if (!protocols) return null;
	return <ProtocolsListSaved {...props} protocols={protocols} />;
};

export default ProtocolsListSavedContainer;
