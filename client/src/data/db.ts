// The local database (ADR 0022): one Dexie database per browser profile. Records are the wire records of the sync
// protocol (ADR 0020/0021) plus the stamp of their last change; only `src/data/` and `src/sync/` touch it.
import type { Hlc, LogEntryData, ProgramData, SettingsData } from "@workout-optimizer/shared";
import Dexie from "dexie";
import type { Table } from "dexie";

export const DB_NAME = "workout-optimizer";

/**
 * A record and the stamp of its last change. A deleted record stays as a tombstone (`deleted: true`, no data), so an
 * older change pulled later can't bring it back.
 */
interface StoredRecord<Data = unknown> {
	id: string;
	hlc: Hlc;
	deleted: boolean;
	data?: Data;
}

export type ProgramRecord = StoredRecord<ProgramData>;
/** `date` and `fieldId` repeat the two halves of the id (`<date>:<fieldId>`) so they can be indexed. */
export interface LogEntryRecord extends StoredRecord<LogEntryData> {
	date: string;
	fieldId: string;
}
export interface SettingsRecord extends StoredRecord<SettingsData> {
	id: "settings";
}

/** A row of any record table, for code that treats the three alike. */
export type AnyRecord = StoredRecord & { date?: string; fieldId?: string };

export type RecordType = "program" | "logEntry" | "settings";

/** The latest pending change of one record. The record itself holds the data, so the outbox holds no copy. */
export interface OutboxEntry {
	key: string; // `${type}:${id}`
	type: RecordType;
	id: string;
	hlc: Hlc;
	/**
	 * Set when the server refused this change (a 400 naming it). Push skips it, it still counts as unsent, and a new
	 * write to the record replaces the row, which clears the mark. Cleared on every app start for one more try.
	 */
	rejected?: boolean;
}

/** What `meta` holds: the device's node id, the last stamp, the sync cursor, the mode and a one-time flag. */
export interface MetaValues {
	node: string;
	clock: Hlc;
	cursor: number;
	mode: "local" | "account";
	/** The account whose data this device holds (set when joining an account; absent for a local-only device). */
	accountId: string;
	persistAsked: boolean;
}
export type MetaKey = keyof MetaValues;
interface MetaRow {
	key: MetaKey;
	value: MetaValues[MetaKey];
}

export const outboxKey = (type: RecordType, id: string) => `${type}:${id}`;

export class AppDatabase extends Dexie {
	programs!: Table<ProgramRecord, string>;
	logEntries!: Table<LogEntryRecord, string>;
	settings!: Table<SettingsRecord, string>;
	outbox!: Table<OutboxEntry, string>;
	meta!: Table<MetaRow, MetaKey>;

	constructor(name: string) {
		super(name);
		this.version(1).stores({
			programs: "id",
			logEntries: "id, date, fieldId, [fieldId+date]",
			settings: "id",
			outbox: "key",
			meta: "key",
		});
	}

	/**
	 * Every table: the scope of a write transaction. A stamp reads and writes `meta`, so each write includes it.
	 */
	get allTables(): Table[] {
		return [this.programs, this.logEntries, this.settings, this.outbox, this.meta];
	}

	/**
	 * The three record tables by record type, for code that treats them alike (sync, `enqueueAll`). The cast hides the
	 * differing `data` and row types; callers only read `id`, `hlc` and `deleted` or write rows they built per type.
	 */
	get recordTables(): Record<RecordType, Table<AnyRecord, string>> {
		return {
			program: this.programs,
			logEntry: this.logEntries,
			settings: this.settings,
		} as unknown as Record<RecordType, Table<AnyRecord, string>>;
	}
}

/** The shared instance of this tab. Tests open a second instance on the same database with `openDatabase`. */
export const db = new AppDatabase(DB_NAME);
export const openDatabase = (name: string = DB_NAME) => new AppDatabase(name);
