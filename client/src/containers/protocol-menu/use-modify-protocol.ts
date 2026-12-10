import { useReport } from "@/contexts/alert";
import { saveProtocol } from "@/data/protocols";
import type { SavedProtocol } from "@/data/protocols";
import type { ProtocolData } from "@workout-optimizer/shared";
import { useCallback } from "react";

// Saves a change to a protocol: `changes` replaces some of name, description, targets and sources. The protocol is edited in
// place, also when it came from the library (it is the user's own once saved), so the editor's URL never changes.
// `options.deleteEntriesOf` also deletes those targets' entries, in the same write (a target's Delete, P-21).
export const useModifyProtocol = () => {
	const report = useReport();
	return useCallback(
		(
			protocol: SavedProtocol,
			changes: Partial<ProtocolData>,
			options?: Parameters<typeof saveProtocol>[3]
		) => {
			const { id, name, description, targets, sources } = { ...protocol, ...changes };
			report(() => saveProtocol(id, { name, description, targets, sources }, undefined, options));
		},
		[report]
	);
};
