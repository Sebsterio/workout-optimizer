/** An id for a level or a metric of a target: short, random, matches the schema's `LocalId`. Make it when the thing is
 * created (in a handler), never while rendering, so it stays the same. */
export const newLocalId = (): string => crypto.randomUUID().slice(0, 8);

/** The namespace of imported target ids (a fixed, random UUID; changing it would split every import's history). */
const IMPORT_NAMESPACE = "8f0d5c1e-3b7a-4c2e-9d61-5a4f2b8e7c90";

const bytesOf = (uuid: string): Uint8Array =>
	Uint8Array.from(uuid.replace(/-/g, "").match(/../g) ?? [], (pair) => parseInt(pair, 16));

/** A name-based UUID, version 5 (RFC 9562): SHA-1 of the namespace's bytes and the name's UTF-8. */
export async function uuidV5(namespace: string, name: string): Promise<string> {
	const input = new Uint8Array([...bytesOf(namespace), ...new TextEncoder().encode(name)]);
	const hash = new Uint8Array(await crypto.subtle.digest("SHA-1", input)).slice(0, 16);
	hash[6] = (hash[6]! & 0x0f) | 0x50; // version 5
	hash[8] = (hash[8]! & 0x3f) | 0x80; // RFC 9562 variant
	const hex = Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("");
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * The id an imported target gets (P-13, ADR 0033): a UUIDv5 of the library copy's id and the published target's id.
 * Every device derives the same id for the same import, so their entries merge on sync, while targets of different
 * library copies, and of the user's own protocols, stay apart.
 */
export const importedTargetId = (protocolId: string, targetId: string): Promise<string> =>
	uuidV5(IMPORT_NAMESPACE, `${protocolId}/${targetId}`);
