/**
 * The text cut to at most `max` UTF-16 units, without a lone high surrogate at the end: a cut through an emoji drops
 * the emoji instead of leaving half of it (the sync schemas refuse lone surrogates).
 */
export function truncate(text: string, max: number): string {
	const cut = text.slice(0, Math.max(0, max));
	const last = cut.charCodeAt(cut.length - 1);
	return last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut;
}
