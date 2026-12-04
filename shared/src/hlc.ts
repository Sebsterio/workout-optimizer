// The hybrid logical clock (ADR 0020): formatting and parsing stamps, the clock a device keeps, the server's clamp and
// the newer-than check. The server uses it in step 9 and the client in step 10.

import { HLC_MAX_DRIFT_MS, Hlc } from "./sync.ts";

export interface HlcParts {
	wall: number;
	counter: number;
	node: string;
}

const MAX_WALL = 999_999_999_999_999;
const MAX_COUNTER = 99_999;
const NODE = /^[0-9a-f]{16}$/;

/** Builds a stamp. Throws when a part is out of range. */
export function formatHlc({ wall, counter, node }: HlcParts): Hlc {
	if (!Number.isInteger(wall) || wall < 0 || wall > MAX_WALL) throw new RangeError("HLC wall out of range");
	if (!Number.isInteger(counter) || counter < 0 || counter > MAX_COUNTER) throw new RangeError("HLC counter out of range");
	if (!NODE.test(node)) throw new RangeError("HLC node must be 16 lowercase hex digits");
	return `${String(wall).padStart(15, "0")}:${String(counter).padStart(5, "0")}:${node}`;
}

/** Splits a stamp into its parts. Throws on a string that isn't a stamp. */
export function parseHlc(hlc: string): HlcParts {
	if (!Hlc.safeParse(hlc).success) throw new TypeError("Not a valid HLC stamp");
	const [wall, counter, node] = hlc.split(":") as [string, string, string];
	return { wall: Number(wall), counter: Number(counter), node };
}

export interface Clock {
	/** A stamp for a local event, newer than every stamp this clock issued or received. */
	tick(): Hlc;
	/** Merges a stamp received from another device. */
	receive(remote: Hlc): void;
	/** The newest stamp issued or merged, or null before the first event. */
	last(): Hlc | null;
}

export function createClock(node: string, now: () => number = Date.now): Clock {
	let last: HlcParts | null = null;

	return {
		tick() {
			const wall = Math.max(last?.wall ?? 0, now());
			const counter = last && wall === last.wall ? last.counter + 1 : 0;
			const stamp = formatHlc({ wall, counter, node });
			last = { wall, counter, node };
			return stamp;
		},
		receive(remoteHlc) {
			const remote = parseHlc(remoteHlc);
			const lastWall = last?.wall ?? -1;
			const wall = Math.max(lastWall, remote.wall, now());
			let counter: number;
			if (wall === lastWall && wall === remote.wall) counter = Math.max(last?.counter ?? 0, remote.counter) + 1;
			else if (wall === lastWall) counter = (last?.counter ?? 0) + 1;
			else if (wall === remote.wall) counter = remote.counter + 1;
			else counter = 0;
			formatHlc({ wall, counter, node }); // throws when out of range, before the state changes
			last = { wall, counter, node };
		},
		last: () => (last ? formatHlc(last) : null),
	};
}

/** Cuts a stamp whose wall time is more than `maxDriftMs` past the server's clock back to that limit. */
export function clampHlc(hlc: Hlc, serverNowMs: number, maxDriftMs: number = HLC_MAX_DRIFT_MS): Hlc {
	const parts = parseHlc(hlc);
	const limit = serverNowMs + maxDriftMs;
	return parts.wall > limit ? formatHlc({ ...parts, wall: limit }) : hlc;
}

/** True when nothing is stored, or `incoming` sorts after `stored`. Equal is false (a duplicate). */
export function isNewer(incoming: Hlc, stored: Hlc | null | undefined): boolean {
	return stored == null || incoming > stored;
}
