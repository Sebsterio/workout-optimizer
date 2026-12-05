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
import { activeRun, block, exeName, inScope, isEnvFile, isGuardrailPath, isPlanFile, readStdin, splitOutsideQuotes, tokenize, withoutHeredocs } from "./lib.mjs";

const HOOK = "guard-edit.mjs";
const SECRETS = ".env files hold secrets and stay unread and unchanged; refer to variables by name";
const ask = (run) =>
	`Guardrail files are the user's during the milestone run (ADR 0030): post the exact diff on the run's tracking issue${run?.tracking ? ` #${run.tracking}` : ""} instead, and don't retry in another form`;

const READ_ONLY = new Set(
	"cat head tail less more ls dir type find grep egrep fgrep rg wc diff cmp file stat du tree jq sha256sum md5sum echo printf gh get-content gc select-string sls get-childitem gci test-path get-item resolve-path write-output".split(" "),
);
const GIT_WRITES = new Set(["checkout", "restore", "rm", "mv", "clean", "apply", "am", "stash", "reset", "cherry-pick"]);
const ENV_RE = /(?<![\w$.])\.env(?:\.[\w.-]+)?(?![\w-])/gi;
const GUARD_RE = /(^|[\s"'=:(\\/])(\.claude|\.github)([\\/\s"')]|$)|claude(\.local)?\.md|\.mcp\.json|\.claude\.json|\.gitleaks(ignore|\.toml)|milestone-run|\brun\.mjs\b/i;

// Searches whose first positional argument (or -e/--regexp/-Pattern value) is a pattern, not a file name. The pattern
// is dropped only when the whole command is understood: every flag before it is on these no-value lists, and the
// pattern holds no `$`, backtick, parenthesis, redirect or separator. Anything else (an unknown or abbreviated flag,
// -f, a cluster such as -ie) leaves the command whole, so a .env in it blocks.
const SEARCHES = new Set(["grep", "egrep", "fgrep", "rg", "select-string", "sls"]);
const GREP_SHORT = /^-[rRnilLcvwxEFPosqHhIazSuN]+$/;
const GREP_LONG = new Set(
	"--recursive --line-number --ignore-case --files-with-matches --files-without-match --count --invert-match --word-regexp --line-regexp --extended-regexp --fixed-strings --perl-regexp --only-matching --no-messages --quiet --with-filename --no-filename --text --null --hidden --no-ignore --smart-case --case-sensitive --no-line-number --color --colour --heading --no-heading --column --vimgrep --multiline".split(" "),
);
const NUM_FLAGS = new Set(["-A", "-B", "-C", "-m", "--max-count", "--context", "--after-context", "--before-context", "--max-depth"]);
const PS_SWITCHES = new Set(["-simplematch", "-casesensitive", "-allmatches", "-notmatch", "-quiet", "-list", "-raw"]);
const PS_PATHS = new Set(["-path", "-literalpath"]);
const safePattern = (t) => t !== undefined && !/[$`()<>;|&]/.test(t);

// A command's tokens without a search's pattern: `grep -rn "\.env" src` → `grep -rn src`. Other commands unchanged.
function withoutSearchPattern(tokens) {
	const exe = exeName(tokens[0] || "");
	let at = SEARCHES.has(exe) ? 1 : -1;
	if (exe === "git") {
		const sub = tokens.findIndex((t, k) => k > 0 && !t.startsWith("-"));
		if (tokens[sub] === "grep") at = sub + 1;
	}
	if (at < 0) return tokens;
	const ps = exe === "select-string" || exe === "sls";
	const rest = tokens.slice(at);
	const drop = (i, n) => (rest.slice(i, i + n).every((t, k) => k < n - 1 || safePattern(t)) ? [...tokens.slice(0, at), ...rest.slice(0, i), ...rest.slice(i + n)] : tokens);
	for (let i = 0; i < rest.length; i++) {
		const t = rest[i];
		const key = t.split("=")[0];
		const lower = key.toLowerCase();
		// The explicit pattern flag, spelled out in full: drop the flag and its value.
		if (ps ? lower === "-pattern" && t === key : t === "-e" || t === "--regexp") return drop(i, 2);
		if (!ps && key === "--regexp") return safePattern(t.slice(9)) ? drop(i, 1) : tokens;
		if (!t.startsWith("-")) return drop(i, 1); // the first positional is the pattern
		if (ps) {
			if (PS_SWITCHES.has(lower)) continue;
			if (PS_PATHS.has(lower) && t === key) {
				i++; // the path stays in the command and is checked
				continue;
			}
			return tokens;
		}
		if (GREP_SHORT.test(t) || GREP_LONG.has(lower) || /^-[ABCm]\d+$/.test(t)) continue;
		if (NUM_FLAGS.has(key)) {
			if (t !== key ? /^\d+$/.test(t.slice(key.length + 1)) : /^\d+$/.test(rest[i + 1] || "")) {
				if (t === key) i++;
				continue;
			}
		}
		return tokens;
	}
	return tokens;
}

// Message text is not a file operation: in git and gh commands, drop the values of message flags, so a commit message
// or issue comment that mentions `.env` or CLAUDE.md doesn't block. Other commands keep their flags (`cat -b .env`).
function withoutMessages(part) {
	const exe = exeName(tokenize(part.trim())[0] || "");
	if (exe !== "git" && exe !== "gh") return part;
	return part.replace(/(^|\s)(-m|--message|-t|--title|-b|--body|--subject)(=|\s+)("(?:[^"\\]|\\.)*"|'[^']*'|\S+)/g, "$1$2$3text");
}

// Returns null, or { reason, run } where run is set when the block comes from the run-only check.
export function checkShell(full, getRun) {
	const parts = splitOutsideQuotes(withoutHeredocs(full)).map(withoutMessages);
	const command = parts.join("\n");
	for (const raw of parts) {
		const text = withoutSearchPattern(tokenize(raw.trim())).join(" ");
		for (const m of text.matchAll(ENV_RE)) {
			if (m[0].toLowerCase() !== ".env.example") return { reason: `the command names ${m[0]}; ${SECRETS}` };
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
		const exe = exeName(tokens[0] || "");
		if (exe === "git") {
			const sub = tokens.slice(1).find((t) => !t.startsWith("-"));
			if (GIT_WRITES.has(sub)) return { reason: `git ${sub} on a guardrail path`, run };
			continue;
		}
		if (exe === "find" && tokens.some((t) => ["-delete", "-exec", "-execdir", "-ok", "-fprint", "-fprintf"].includes(t))) {
			return { reason: "find with -delete/-exec on a guardrail path", run };
		}
		if (exe === "sed" && !tokens.some((t) => /^(-i|--in-place)/.test(t))) continue;
		if (exe === "node" && tokens[1] === "--test") continue;
		if (READ_ONLY.has(exe)) continue;
		return { reason: `\`${tokens[0]}\` on a guardrail path (${(raw.match(GUARD_RE) || [""])[0].trim()})`, run };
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
		if (!inScope(cwd, typeof ti.command === "string" ? ti.command : "")) process.exit(0);

		if (typeof ti.command === "string") {
			const found = checkShell(ti.command, () => (run = activeRun(cwd)));
			if (found) block(HOOK, found.run ? `${found.reason}. ${ask(found.run)}.` : `${found.reason}.`);
			process.exit(0);
		}
		const path = ti.file_path || ti.notebook_path;
		if (typeof path !== "string") process.exit(0);
		if (isEnvFile(path)) block(HOOK, `${path}: ${SECRETS}.`);
		if (input.tool_name === "Read") process.exit(0);
		if (isGuardrailPath(path) && !isPlanFile(path)) {
			run = activeRun(cwd);
			if (run) block(HOOK, `${path} is a guardrail file. ${ask(run)}.`);
		}
	} catch (e) {
		block(HOOK, `the hook failed (${String(e?.message || e).split("\n")[0]}), so the call is blocked. ${ask(run)}.`);
	}
	process.exit(0);
}

main();
