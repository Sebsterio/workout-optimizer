// M4a acceptance tests (#160) for the record shapes of the entry model (ADR 0032, docs/spec): the schema rules that
// #161 builds. Each test is expected to fail until #161 lands (`it.fails`, titled with the issue and the spec ID); when
// the feature exists, drop the `.fails` and the "#161: " prefix.
import { Change, EntryData, ProtocolData } from "@workout-optimizer/shared";
import { describe, expect, it } from "vitest";

const TARGET = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const line = (values: Record<string, number | boolean> = { "m-sets": 3 }, done = true) => ({
	values,
	done,
});
const entry = (details: unknown[], overrides: Record<string, unknown> = {}) => ({
	date: "2026-12-05",
	targetId: TARGET,
	details,
	level: null,
	...overrides,
});
const accepted = (data: unknown) => EntryData.safeParse(data).success;

describe("M-4: the lines of an entry", () => {
	it.fails("#161: M-4: an entry holds at most 20 lines", () => {
		const lines = (count: number) => Array.from({ length: count }, (_, i) => line({ "m-sets": i }));
		expect(accepted(entry(lines(1)))).toBe(true);
		expect(accepted(entry(lines(20)))).toBe(true);
		expect(accepted(entry(lines(21)))).toBe(false);
		expect(accepted(entry(lines(50)))).toBe(false);
	});

	it.fails("#161: M-4: a number value is a whole number from 0 to 999", () => {
		const withValue = (value: unknown) => entry([line({ "m-sets": value as number })]);
		expect(accepted(withValue(0))).toBe(true);
		expect(accepted(withValue(7))).toBe(true);
		expect(accepted(withValue(999))).toBe(true);
		expect(accepted(withValue(1000))).toBe(false);
		expect(accepted(withValue(-1))).toBe(false);
		expect(accepted(withValue(1.5))).toBe(false);
		expect(accepted(withValue(Number.NaN))).toBe(false);
	});

	it.fails("#161: M-4: a checkbox value is a boolean, and a line is a log (done) or a plan", () => {
		expect(
			accepted(entry([line({ "m-done": true }, true), line({ "m-done": false }, false)]))
		).toBe(true);
		expect(accepted(entry([line({ "m-done": "yes" as unknown as boolean })]))).toBe(false);
		expect(accepted(entry([{ values: { "m-sets": 3 } }]))).toBe(false);
	});

	it.fails("#161: M-4: a line can lack a value for a metric (an emptied number box)", () => {
		expect(accepted(entry([line({}, false)]))).toBe(true);
	});

	it.fails(
		"#161: M-4: the same limits hold in the pushed change (a 20-line entry is valid, 21 is not)",
		() => {
			const change = (count: number) => ({
				type: "entry",
				id: `2026-12-05:${TARGET}`,
				hlc: "001796358870123:00000:0123456789abcdef",
				deleted: false,
				data: entry(Array.from({ length: count }, () => line())),
			});
			expect(Change.safeParse(change(20)).success).toBe(true);
			expect(Change.safeParse(change(21)).success).toBe(false);
		}
	);
});

const level = { id: "l-1", label: "Hard", intensity: 3, recovery: 2 };
const metric = { id: "m-sets", label: "sets", type: "number", default: 3 };
const protocolWith = (overrides: Record<string, unknown>) => ({
	name: "Mine",
	description: "",
	targets: [{ id: TARGET, name: "Arms", icon: "arms", levels: [], metrics: [], ...overrides }],
	sources: [],
});
const protocolAccepted = (data: unknown) => ProtocolData.safeParse(data).success;

describe("P-29: a target needs a level or a metric", () => {
	it.fails("#161: P-29: a target with neither a level nor a metric is refused", () => {
		// The valid cases come first: today's strict schema refuses the new shape whatever the target holds
		expect(protocolAccepted(protocolWith({ levels: [level] }))).toBe(true);
		expect(protocolAccepted(protocolWith({ levels: [], metrics: [] }))).toBe(false);
	});

	it.fails("#161: P-29: a target with only a level is accepted", () => {
		expect(protocolAccepted(protocolWith({ levels: [level], metrics: [] }))).toBe(true);
	});

	it.fails("#161: P-29: a target with only a metric is accepted", () => {
		expect(protocolAccepted(protocolWith({ levels: [], metrics: [metric] }))).toBe(true);
	});

	it.fails("#161: P-29: one empty target among valid ones refuses the whole protocol", () => {
		const good = { id: TARGET, name: "Arms", icon: "arms", levels: [level], metrics: [] };
		const empty = {
			id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
			name: "Legs",
			icon: "legs",
			levels: [],
			metrics: [],
		};
		expect(protocolAccepted({ name: "Mine", description: "", targets: [good], sources: [] })).toBe(
			true
		);
		expect(
			protocolAccepted({ name: "Mine", description: "", targets: [good, empty], sources: [] })
		).toBe(false);
	});
});
