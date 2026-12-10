#!/usr/bin/env node
// PreToolUse hook (Bash, PowerShell, Edit, Write, MultiEdit, NotebookEdit), registered in the project settings and,
// during a milestone run, also as a user-level copy (ADR 0030).
//   Always:
//   - Edit, Write, MultiEdit, NotebookEdit: blocks changes to .env files (not .env.example).
//   - Bash, PowerShell: blocks any command that names a .env file (not .env.example). A grep/rg/Select-String search
//     pattern is not a file name, so `grep -rn "\.env" server` is allowed; `grep KEY .env` is not.
//   - Read (only where registered for it): blocks .env files. The project relies on its Read deny rules instead.
//   Only while a run is active (the marker, lib.mjs activeRun):
//   - Edit, Write, MultiEdit, NotebookEdit: blocks changes to guardrail files (.claude/**, .github/**, CLAUDE.md,
//     CLAUDE.local.md, .mcp.json, ~/.claude.json, the gitleaks config, the marker), including ~/.claude/** but not
//     the plan files under ~/.claude/plans/.
//   - Bash, PowerShell: blocks commands that name a guardrail path unless they only read it (cat, grep, git diff, ...).
// The shell check is a heuristic. The second layer is guard-merge.mjs, which won't merge a PR that changes a guardrail
// path, and the last is the user's review of the run's PR into main.
//
// `--repo <path>` limits the hook to sessions whose working directory is in that repo or one of its worktrees, so the
// user-level registration doesn't affect other projects. Exit 2 blocks the call and shows stderr to Claude.
import {
	activeRun,
	block,
	exeName,
	inScope,
	isEnvFile,
	isGuardrailPath,
	isPlanFile,
	readStdin,
	splitOutsideQuotes,
	tokenize,
	withoutHeredocs,
} from './lib.mjs';

const HOOK = 'guard-edit.mjs';
const SECRETS = '.env files hold secrets and stay unread and unchanged; refer to variables by name';
const ask = (run) =>
	`Guardrail files are the user's during the milestone run (ADR 0030): post the exact diff on the run's tracking issue${run?.tracking ? ` #${run.tracking}` : ''} instead, and don't retry in another form`;

const READ_ONLY = new Set(
	'cat head tail less more ls dir type find grep egrep fgrep rg wc diff cmp file stat du tree jq sha256sum md5sum echo printf gh get-content gc select-string sls get-childitem gci test-path get-item resolve-path write-output'.split(
		' ',
	),
);
const GIT_WRITES = new Set(['checkout', 'restore', 'rm', 'mv', 'clean', 'apply', 'am', 'stash', 'reset', 'cherry-pick']);
const ENV_RE = /(?<![\w$.])\.env(?:\.[\w.-]+)?(?![\w-])/gi;
const GUARD_RE =
	/(^|[\s"'=:(\\/])(\.claude|\.github)([\\/\s"')]|$)|claude(\.local)?\.md|\.mcp\.json|\.claude\.json|\.gitleaks(ignore|\.toml)|milestone-run|\brun\.mjs\b/i;

// Searches whose first positional argument (or -e/--regexp/-Pattern value) is a pattern, not a file name. The pattern
// is dropped only when the whole command is understood: every flag anywhere in it is on these lists, and the pattern
// holds no `$`, backtick, brace, parenthesis, redirect or separator. Anything else (an unknown or abbreviated flag, -f,
// a cluster such as -ie, a second -e) leaves the command whole, so a .env in it blocks.
const SEARCHES = new Set(['grep', 'egrep', 'fgrep', 'rg', 'select-string', 'sls']);
const GREP_SHORT = /^-[rRnilLcvwxEFPosqHhIazSuN]+$/;
const GREP_LONG = new Set(
	'--recursive --line-number --ignore-case --files-with-matches --files-without-match --count --invert-match --word-regexp --line-regexp --extended-regexp --fixed-strings --perl-regexp --only-matching --no-messages --quiet --with-filename --no-filename --text --null --hidden --no-ignore --smart-case --case-sensitive --no-line-number --color --colour --heading --no-heading --column --vimgrep --multiline'.split(
		' ',
	),
);
const NUM_FLAGS = new Set(['-A', '-B', '-C', '-m', '--max-count', '--context', '--after-context', '--before-context', '--max-depth']);
// Flags whose value is a glob or a file type: the value stays in the checked text (`-g '.env*'` still blocks).
const VALUE_FLAGS = new Set(['--include', '--exclude', '--exclude-dir', '-g', '--glob', '--iglob', '-t', '--type', '-T', '--type-not']);
const PS_SWITCHES = new Set(['-simplematch', '-casesensitive', '-allmatches', '-notmatch', '-quiet', '-list', '-raw']);
const PS_PATHS = new Set(['-path', '-literalpath']);
const safePattern = (t) => t !== undefined && !/[$`(){}<>;|&]/.test(t);

// How many tokens the known flag at rest[i] takes (1 or 2), or 0 for a flag this hook doesn't know.
function knownFlag(rest, i, ps) {
	const t = rest[i];
	const key = t.split('=')[0];
	const lower = key.toLowerCase();
	if (ps) return PS_SWITCHES.has(lower) ? 1 : PS_PATHS.has(lower) && t === key ? 2 : 0;
	if (t === '--' || GREP_SHORT.test(t) || GREP_LONG.has(lower) || /^-[ABCm]\d+$/.test(t)) return 1;
	if (NUM_FLAGS.has(key)) return t !== key ? (/^\d+$/.test(t.slice(key.length + 1)) ? 1 : 0) : /^\d+$/.test(rest[i + 1] || '') ? 2 : 0;
	if (VALUE_FLAGS.has(key)) return t !== key ? 1 : 2;
	return 0;
}

// A command's tokens without a search's pattern: `grep -rn "\.env" src` → `grep -rn src`. Other commands unchanged.
function withoutSearchPattern(tokens) {
	const exe = exeName(tokens[0] || '');
	let at = SEARCHES.has(exe) ? 1 : -1;
	if (exe === 'git') {
		const sub = tokens.findIndex((t, k) => k > 0 && !t.startsWith('-'));
		if (tokens[sub] === 'grep') at = sub + 1;
	}
	if (at < 0) return tokens;
	const ps = exe === 'select-string' || exe === 'sls';
	const rest = tokens.slice(at);
	const isPatternFlag = (t) => (ps ? t.toLowerCase() === '-pattern' : t === '-e' || t === '--regexp' || t.startsWith('--regexp='));
	// With a pattern flag anywhere, every positional argument is a file: `grep .env -e KEY` reads .env.
	const explicit = rest.some(isPatternFlag);
	let pattern = -1;
	let width = 0;
	for (let i = 0; i < rest.length;) {
		const t = rest[i];
		if (pattern < 0 && isPatternFlag(t)) {
			[pattern, width] = [i, t.includes('=') ? 1 : 2];
			i += width;
		} else if (t.startsWith('-') && t !== '-') {
			const n = knownFlag(rest, i, ps);
			if (!n) return tokens;
			i += n;
		} else {
			if (pattern < 0 && !explicit) [pattern, width] = [i, 1];
			i++;
		}
	}
	if (pattern < 0) return tokens;
	const value = width === 2 ? rest[pattern + 1] : rest[pattern].replace(/^--regexp=/, '');
	if (!safePattern(value)) return tokens;
	return [...tokens.slice(0, at), ...rest.slice(0, pattern), ...rest.slice(pattern + width)];
}

// Message text is not a file operation: drop the message values of git commit/tag/notes/merge/stash (-m) and of gh
// (-t, -b), so a commit message or issue comment that mentions `.env` or CLAUDE.md doesn't block. Other commands keep
// their flags (`cat -b .env`, `git diff -b .env`, `git commit -t .env`).
const GIT_MESSAGE = /(^|\s)(-m|--message)(=|\s+)("(?:[^"\\]|\\.)*"|'[^']*'|\S+)/g;
const GH_MESSAGE = /(^|\s)(-t|--title|-b|--body)(=|\s+)("(?:[^"\\]|\\.)*"|'[^']*'|\S+)/g;
function withoutMessages(part) {
	const tokens = tokenize(part.trim());
	const exe = exeName(tokens[0] || '');
	if (exe === 'gh') return part.replace(GH_MESSAGE, '$1$2$3text');
	if (exe !== 'git') return part;
	let i = 1;
	while (i < tokens.length && tokens[i].startsWith('-')) i += tokens[i] === '-C' || tokens[i] === '-c' ? 2 : 1;
	return ['commit', 'tag', 'notes', 'merge', 'stash'].includes(tokens[i]) ? part.replace(GIT_MESSAGE, '$1$2$3text') : part;
}

// Returns null, or { reason, run } where run is set when the block comes from the run-only check.
export function checkShell(full, getRun) {
	const parts = splitOutsideQuotes(withoutHeredocs(full)).map(withoutMessages);
	const command = parts.join('\n');
	for (const raw of parts) {
		// A value glued to a short flag is still a file name: `-F.env` → `-F .env`.
		const text = withoutSearchPattern(tokenize(raw.trim()))
			.map((t) => t.replace(/^(-[A-Za-z])(?=\.)/, '$1 '))
			.join(' ');
		for (const m of text.matchAll(ENV_RE)) {
			if (m[0].toLowerCase() !== '.env.example') return { reason: `the command names ${m[0]}; ${SECRETS}` };
		}
	}
	if (!GUARD_RE.test(command)) return null;
	const run = getRun();
	if (!run) return null;
	for (const raw of parts) {
		if (!GUARD_RE.test(raw)) continue;
		// A redirect into a guardrail path is a write, whatever the command.
		for (const r of raw.matchAll(/>{1,2}\s*["']?([^\s"'>]+)/g)) {
			if (isGuardrailPath(r[1])) return { reason: `the command writes to ${r[1]}`, run };
		}
		const tokens = tokenize(raw.trim());
		const exe = exeName(tokens[0] || '');
		if (exe === 'git') {
			const sub = tokens.slice(1).find((t) => !t.startsWith('-'));
			if (GIT_WRITES.has(sub)) return { reason: `git ${sub} on a guardrail path`, run };
			continue;
		}
		if (exe === 'find' && tokens.some((t) => ['-delete', '-exec', '-execdir', '-ok', '-fprint', '-fprintf'].includes(t))) {
			return { reason: 'find with -delete/-exec on a guardrail path', run };
		}
		if (exe === 'sed' && !tokens.some((t) => /^(-i|--in-place)/.test(t))) continue;
		if (exe === 'node' && tokens[1] === '--test') continue;
		// The runbook's first command only prints the marker; `start` and `end` stay blocked.
		if (exe === 'node' && tokens.length === 3 && /^(\.[\/])?\.claude[\/]hooks[\/]run\.mjs$/.test(tokens[1]) && tokens[2] === 'status')
			continue;
		if (READ_ONLY.has(exe)) continue;
		return { reason: `\`${tokens[0]}\` on a guardrail path (${(raw.match(GUARD_RE) || [''])[0].trim()})`, run };
	}
	return null;
}

async function main() {
	let input;
	try {
		input = JSON.parse(await readStdin());
	} catch {
		process.exit(0);
	}
	let run;
	try {
		const ti = input?.tool_input || {};
		const cwd = input.cwd || process.cwd();
		if (!inScope(cwd, typeof ti.command === 'string' ? ti.command : '')) process.exit(0);

		if (typeof ti.command === 'string') {
			const found = checkShell(ti.command, () => (run = activeRun(cwd)));
			if (found) block(HOOK, found.run ? `${found.reason}. ${ask(found.run)}.` : `${found.reason}.`);
			process.exit(0);
		}
		const path = ti.file_path || ti.notebook_path;
		if (typeof path !== 'string') process.exit(0);
		if (isEnvFile(path)) block(HOOK, `${path}: ${SECRETS}.`);
		if (input.tool_name === 'Read') process.exit(0);
		if (isGuardrailPath(path) && !isPlanFile(path)) {
			run = activeRun(cwd);
			if (run) block(HOOK, `${path} is a guardrail file. ${ask(run)}.`);
		}
	} catch (e) {
		block(HOOK, `the hook failed (${String(e?.message || e).split('\n')[0]}), so the call is blocked. ${ask(run)}.`);
	}
	process.exit(0);
}

main();
