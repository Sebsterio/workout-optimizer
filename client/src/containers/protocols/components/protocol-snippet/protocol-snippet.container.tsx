import { useReport } from "@/contexts/alert";
import {
	deleteProtocol,
	duplicateProtocol,
	setCurrentProtocol,
	useCurrentProtocol,
	useProtocol,
} from "@/data/protocols";
import { useState } from "react";

import { AskDialog } from "@/containers/modal/components";

import ProtocolSnippet from "./protocol-snippet";
import type { ProtocolSnippetParentProps } from "./protocol-snippet";

const ProtocolSnippetContainer = (props: ProtocolSnippetParentProps) => {
	const { protocol } = props;
	const report = useReport();
	const current = useCurrentProtocol();
	// "Saved" means a protocol record with this id exists (a library protocol is saved under its own id)
	const saved = useProtocol(protocol.id);
	// Delete (or Reset, P-7) asks first (P-6)
	const [asking, setAsking] = useState(false);

	// Keep data: the protocol goes and its targets are archived, entries kept. And data: their entries go too, except
	// those of targets another saved protocol still holds (the data layer checks) (P-6)
	const remove = (deleteData: boolean) => {
		setAsking(false);
		report(() => deleteProtocol(protocol.id, undefined, { deleteData }));
	};

	return (
		<>
			<ProtocolSnippet
				{...props}
				isActivated={current?.id === protocol.id}
				isSaved={!!saved}
				activate={() => report(() => setCurrentProtocol(protocol.id))}
				duplicate={() => report(() => duplicateProtocol(protocol.id))}
				remove={() => setAsking(true)}
			/>
			{asking && (
				<AskDialog
					title={`Delete ${protocol.name}?`}
					onCancel={() => setAsking(false)}
					choices={[
						{ label: "Delete protocol, keep data", onChoose: () => remove(false) },
						{ label: "Delete protocol and data", onChoose: () => remove(true) },
					]}
				>
					<p>Keep data keeps the entries of its targets, for statistics.</p>
					<p>And data deletes them, except where another protocol still holds the target.</p>
				</AskDialog>
			)}
		</>
	);
};

export default ProtocolSnippetContainer;
