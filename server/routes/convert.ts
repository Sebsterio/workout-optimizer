// Conversions between the wire format (ISO strings) and the stored one (Dates), shared by the route files.

/** A date from the request: an ISO string becomes a Date, `null` and `undefined` stay as they are. */
export function toDate(value: string | null | undefined): Date | null | undefined {
	return value ? new Date(value) : (value as null | undefined);
}

/** A stored date as the contract has it: an ISO string, or null when there is none. */
export function toIso(value: Date | null | undefined): string | null {
	return value ? value.toISOString() : null;
}
