#!/usr/bin/env node
// PreToolUse hook for the M4 run (ADR 0028), registered in the user's ~/.claude/settings.json, not in the project:
//   - Read: blocks .env files (not .env.example).
//   - Edit, Write, MultiEdit, NotebookEdit: blocks changes to guardrail files (.claude/**, .github/**, CLAUDE.md,
//     CLAUDE.local.md, .mcp.json, ~/.claude.json, the gitleaks config, .env files), including ~/.claude/**.
//   - Bash, PowerShell: blocks any command that names a .env file (not .env.example), and commands that name a
//     guardrail path unless they only read it (cat, grep, git diff, ...).
// The shell check is a heuristic. The second layer is guard-merge.mjs, which won't merge a PR that changes a guardrail
// path, and the last is the user's review of the m4 -> main PR.
//
// `--repo <path>` limits the hook to sessions whose working directory is in that repo or one of its worktrees, so the
// user-level registration doesn't affect other projects. Exit 2 blocks the call and shows stderr to Claude.
import { block, inScope, isEnvFile, isGuardrailPath, readStdin, tokenize, withoutHeredocs } from "./lib.mjs";

const HOOK = "guard-edit.mjs (M4 run)";
const ASK = "Guardrail files are the user's during the M4 run (ADR 0028): post the exact diff on the tracking issue \"M4: guardrail changes requested\" instead, and don't retry in another form";

const READ_ONLY = new Set(
	"cat head tail less more ls dir type find grep egrep fgrep rg wc diff cmp file stat du tree jq sha256sum md5sum echo printf gh get-content gc select-string sls get-childitem gci test-path get-item resolve-path write-output".split(" "),
);
const GIT_WRITES = new Set(["checkout", "restore", "rm", "mv", "clean", "apply", "am", "stash", "reset", "cherry-pick"]);
const ENV_RE = /(?<![\w$.])\.env(?:\.[\w.-]+)?(?![\w-])/gi;
const GUARD_RE = /(^|[\s"'=:(\\/])(\.claude|\.github)([\\/\s"')]|$)|claude(\.local)?\.md|\.mcp\.json|\.claude\.json|\.gitleaks(ignore|\.toml)/i;

// Message text is not a file operation: drop the values of message flags and heredoc bodies before checking, so a
// commit message or issue comment that mentions `.env` or CLAUDE.md doesn't stall the run. A redirect stays visible.
function withoutText(command) {
	return withoutHeredocs(command)
		.replace(/(^|\s)(-m|--message|-t|--title|-b|--body|--subject)(=|\s+)("(?:[^"\\]|\\.)*"|'[^']*'|\S+)/g, "$1$2$3text");
}

export function checkShell(full) {
	const command = withoutText(full);
	for (const m of command.matchAll(ENV_RE)) {
		if (m[0].toLowerCase() !== ".env.example") return `the command names ${m[0]}; .env files hold secrets and stay unread and unchanged`;
	}
	for (const raw of command.split(/&&|\|\||[;|\n]/)) {
		if (!GUARD_RE.test(raw)) continue;
		// A redirect into a guardrail path is a write, whatever the command.
		for (const r of raw.matchAll(/>{1,2}\s*["']?([^\s"'>]+)/g)) {
			if (isGuardrailPath(r[1])) return `the command writes to ${r[1]}`;
		}
		const tokens = tokenize(raw.trim());
		const exe = (tokens[0] || "").replace(/^.*[\\/]/, "").replace(/\.exe$/i, "").toLowerCase();
		if (exe === "git") {
			const sub = tokens.slice(1).find((t) => !t.startsWith("-"));
			if (GIT_WRITES.has(sub)) return `git ${sub} on a guardrail path`;
			continue;
		}
		if (exe === "find" && tokens.some((t) => ["-delete", "-exec", "-execdir", "-ok", "-fprint", "-fprintf"].includes(t))) {
			return "find with -delete/-exec on a guardrail path";
		}
		if (exe === "sed" && !tokens.some((t) => /^(-i|--in-place)/.test(t))) continue;
		if (exe === "node" && tokens[1] === "--test") continue;
		if (READ_ONLY.has(exe)) continue;
		return `\`${tokens[0]}\` on a guardrail path (${(raw.match(GUARD_RE) || [""])[0].trim()})`;
	}
	return "";
}

async function main() {
	let input;
	try {
		input = JSON.parse(await readStdin());
	} catch {
		process.exit(0);
	}
	try {
		const ti = input?.tool_input || {};
		if (!inScope(input.cwd || process.cwd(), typeof ti.command === "string" ? ti.command : "")) process.exit(0);

		if (typeof ti.command === "string") {
			const reason = checkShell(ti.command);
			if (reason) block(HOOK, `${reason}. ${ASK}.`);
			process.exit(0);
		}
		const path = ti.file_path || ti.notebook_path;
		if (input.tool_name === "Read") {
			if (typeof path === "string" && isEnvFile(path)) block(HOOK, `${path} holds secrets and stays unread.`);
			process.exit(0);
		}
		if (typeof path === "string" && isGuardrailPath(path)) {
			block(HOOK, `${path} is a guardrail file${isEnvFile(path) ? " (secrets)" : ""}. ${ASK}.`);
		}
	} catch (e) {
		block(HOOK, `the hook failed (${String(e?.message || e).split("\n")[0]}), so the call is blocked. ${ASK}.`);
	}
	process.exit(0);
}

main();
