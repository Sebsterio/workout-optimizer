import type { SavedProtocol } from "@/data/protocols";

/** The tracker's rows: the protocol's targets in protocol order, except hidden ones (T-4, P-22). */
export const visibleTargets = (protocol: SavedProtocol | null | undefined) =>
	(protocol?.targets ?? []).filter((target) => !target.hidden);
