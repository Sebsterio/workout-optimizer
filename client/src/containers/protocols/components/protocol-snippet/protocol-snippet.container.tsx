import { useReport } from "@/contexts/alert";
import {
	deleteProtocol,
	duplicateProtocol,
	setCurrentProtocol,
	useCurrentProtocol,
	useProtocol,
} from "@/data/protocols";

import ProtocolSnippet from "./protocol-snippet";
import type { ProtocolSnippetParentProps } from "./protocol-snippet";

const ProtocolSnippetContainer = (props: ProtocolSnippetParentProps) => {
	const { protocol } = props;
	const report = useReport();
	const current = useCurrentProtocol();
	// "Saved" means a protocol record with this id exists (a library protocol is saved under its own id)
	const saved = useProtocol(protocol.id);

	return (
		<ProtocolSnippet
			{...props}
			isActivated={current?.id === protocol.id}
			isSaved={!!saved}
			activate={() => report(() => setCurrentProtocol(protocol.id))}
			duplicate={() => report(() => duplicateProtocol(protocol.id))}
			remove={() => report(() => deleteProtocol(protocol.id))}
		/>
	);
};

export default ProtocolSnippetContainer;
