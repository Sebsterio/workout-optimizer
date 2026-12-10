import type { SavedProtocol } from "@/data/protocols";

import { Column, MiniSpinner, TrackerTarget } from "../index";

const Side = ({ protocol }: { protocol: SavedProtocol | null | undefined }) => {
	return (
		<Column
			isSide
			head={[<MiniSpinner />]}
			body={
				protocol
					? protocol.targets.map((target) => (
							<TrackerTarget key={target.id} protocolId={protocol.id} target={target} />
						))
					: []
			}
		/>
	);
};

export default Side;
