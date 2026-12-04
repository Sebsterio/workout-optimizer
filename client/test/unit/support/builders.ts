// Small builders for the data-layer and sync tests: valid ProgramData and LogEntryData (they must pass the shared Zod
// schemas, which the fake server checks), fixed ids and stamps.
import { formatHlc, parseHlc } from "@workout-optimizer/shared";
import type { Hlc, ProgramData } from "@workout-optimizer/shared";

export type LogData = {
	date: string;
	fieldId: string;
	intensity: number;
	rest: number;
	params: Record<string, number | boolean>;
	notes?: string;
};
export type FieldData = ProgramData["fields"][number];

// Fixed ids that pass the contract's Uuid check (RFC 4122 v4 shape).
export const ID_A = "11111111-1111-4111-8111-111111111111";
export const ID_B = "22222222-2222-4222-8222-222222222222";
export const ID_C = "33333333-3333-4333-8333-333333333333";
export const FIELD_X = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const FIELD_Y = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

export const REMOTE_NODE = "fedcba9876543210";

export function field(id: string, name = "Arms", overrides: Partial<FieldData> = {}): FieldData {
	return {
		id,
		name,
		icon: "arms",
		levels: [
			{ id: "l-light", label: "Light", intensity: 1, rest: 0 },
			{ id: "l-hard", label: "Hard", intensity: 3, rest: 2 },
		],
		params: [
			{ id: "p-sets", label: "sets", type: "number", default: 3 },
			{ id: "p-done", label: "done", type: "checkbox" },
		],
		...overrides,
	};
}

export function programData(
	name = "My program",
	fields: FieldData[] = [field(FIELD_X)]
): ProgramData {
	return { name, description: "A program", fields };
}

export function logData(date: string, fieldId: string, overrides: Partial<LogData> = {}): LogData {
	return {
		date,
		fieldId,
		intensity: 2,
		rest: 1,
		params: { "p-sets": 3, "p-done": true },
		...overrides,
	};
}

/** A stamp from another device, `msFromNow` after the current time. */
export function remoteStamp(msFromNow = 0, counter = 0, now = Date.now()): Hlc {
	return formatHlc({ wall: now + msFromNow, counter, node: REMOTE_NODE });
}

/** A stamp from another device whose wall time is `deltaMs` after (or before, if negative) `hlc`'s. */
export function shiftStamp(hlc: Hlc, deltaMs: number): Hlc {
	const { wall } = parseHlc(hlc);
	return formatHlc({ wall: wall + deltaMs, counter: 0, node: REMOTE_NODE });
}

/** The days "2026-01-01", "2026-01-02", … (UTC arithmetic on plain dates, so no time zone or DST effects). */
export function days(count: number): string[] {
	return Array.from({ length: count }, (_, i) =>
		new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)
	);
}
