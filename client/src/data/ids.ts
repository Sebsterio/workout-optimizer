/** An id for a level or a param of a field: short, random, matches the schema's `LocalId`. Make it when the thing is
 * created (in a handler), never while rendering, so it stays the same. */
export const newLocalId = (): string => crypto.randomUUID().slice(0, 8);
