/**
 * The text cut to at most `max` UTF-16 units, without a lone high surrogate at the end: a cut through an emoji drops
 * the emoji instead of leaving half of it (the sync schemas refuse lone surrogates).
 */
export function truncate(text: string, max: number): string {
	const cut = text.slice(0, Math.max(0, max));
	const last = cut.charCodeAt(cut.length - 1);
	return last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut;
}

const LONE_SURROGATE = /\p{Surrogate}/gu; // in unicode mode a pair is one code point, so only a lone one matches

/**
 * Typed or pasted text as the records' string rule accepts it (ADR 0032): no control characters (U+0000 to U+001F) and
 * no lone surrogates, so a save can't fail on them. `multiline` text (descriptions and notes) keeps line feeds and tabs;
 * there a carriage return before a line feed goes, and a lone one becomes a line feed.
 */
export function cleanInput(
	text: string,
	{ multiline = false }: { multiline?: boolean } = {}
): string {
	const source = multiline ? text.replace(/\r\n?/g, "\n") : text;
	let kept = "";
	for (const char of source.replace(LONE_SURROGATE, "")) {
		const code = char.charCodeAt(0);
		if (code >= 0x20 || (multiline && (code === 0x0a || code === 0x09))) kept += char;
	}
	return kept;
}
