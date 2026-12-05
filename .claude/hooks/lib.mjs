// Shared helpers for the guard hooks. No dependencies: during a milestone run the hooks also run from a copy outside the
// repo (ADR 0030).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

export function readStdin() {
	return new Promise((resolve) => {
		let data = "";
		process.stdin.setEncoding("utf8");
		process.stdin.on("data", (c) => (data += c));
		process.stdin.on("end", () => resolve(data));
	});
}

// Programs that run their argument as a command line: their arguments are checked as commands too.
const SHELLS = new Set(["bash", "sh", "zsh", "cmd", "powershell", "pwsh", "start-process", "invoke-expression", "iex", "wsl", "env", "xargs", "npx", "npm-exec"]);
const SHELL_FLAGS = new Set(["-c", "/c", "/k", "/s", "-command", "-argumentlist", "-noprofile", "-noninteractive", "-filepath", "-wait", "-nonewwindow", "-lc", "--"]);

// Split a command line on `;`, `|`, `||`, `&&` and newlines, but not inside quotes: `grep -E "a|b" f` is one command.
// Used where a false split would block a harmless command (guard-edit); segments() keeps the plain split, which errs
// towards checking more.
export function splitOutsideQuotes(s) {
	const out = [];
	let cur = "";
	let quote = "";
	for (let i = 0; i < s.length; i++) {
		const c = s[i];
		if (quote) {
			cur += c;
			if (quote === '"' && c === "\\" && i + 1 < s.length) cur += s[++i];
			else if (c === quote) quote = "";
		} else if (c === '"' || c === "'") {
			quote = c;
			cur += c;
		} else if (c === ";" || c === "\n" || c === "|" || (c === "&" && s[i + 1] === "&")) {
			out.push(cur);
			cur = "";
			if ((c === "|" || c === "&") && s[i + 1] === c) i++;
		} else cur += c;
	}
	out.push(cur);
	return out.filter((part) => part.trim());
}

// Split a shell command on separators, then tokenize each part with simple quote handling. A segment that runs another
// shell (`bash -c '…'`, `cmd /c "…"`, `Start-Process gh -ArgumentList '…'`) also yields the inner command's segments.
// Good enough for the commands Claude writes; the rulesets and the final review cover anything cleverer.
export function segments(command, depth = 0) {
	const out = [];
	for (const part of withoutHeredocs(command).split(/&&|\|\||[;|\n]/)) {
		const tokens = tokenize(part);
		if (!tokens.length) continue;
		out.push(tokens);
		const shellAt = tokens.findIndex((t) => SHELLS.has(exeName(t)));
		if (shellAt >= 0 && depth < 3) {
			const inner = tokens
				.slice(shellAt + 1)
				.filter((t) => !SHELL_FLAGS.has(t.toLowerCase()))
				.join(" ");
			out.push(...segments(inner, depth + 1));
		}
	}
	return out;
}

// A heredoc's body is data (a PR body, a file's text), not commands: replace it with a placeholder. Unless it feeds a
// shell (`bash <<EOF`), where the body is commands and stays.
export function withoutHeredocs(command) {
	return command.replace(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n\s*\2\s*(?=\n|$)/g, (match, _q, _tag, offset) => {
		const line = command.slice(command.lastIndexOf("\n", offset) + 1, offset);
		const feedsShell = line.split(/[|;&]/).some((part) => SHELLS.has(exeName(tokenize(part)[0] || "")));
		return feedsShell ? match : "<<heredoc";
	});
}

export function tokenize(s) {
	const out = [];
	const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
	let m;
	while ((m = re.exec(s))) out.push(m[1] ?? m[2] ?? m[3]);
	return out;
}

// `C:\x\gh.exe` → `gh`; `Start-Process` → `start-process`.
export const exeName = (t) => String(t).replace(/^.*[\\/]/, "").replace(/\.(exe|cmd|bat)$/i, "").toLowerCase();

// Index of the `gh` executable in a token list, or -1.
export const ghIndex = (tokens) => tokens.findIndex((t) => exeName(t) === "gh");

// `--repo <path>` on the hook's command line limits it to sessions working in that repo or one of its worktrees, or to
// commands that name the repo. The user-level copies are registered with it (ADR 0030), so they don't affect other
// projects. Without it, always in scope.
export function inScope(cwd, command = "") {
	const i = process.argv.indexOf("--repo");
	if (i < 0) return true;
	const norm = (p) => resolve(p).replace(/\\/g, "/").toLowerCase();
	const repo = norm(process.argv[i + 1] || "");
	const name = repo.split("/").pop();
	if (name && command.toLowerCase().includes(name)) return true;
	const here = norm(cwd);
	if (here === repo || here.startsWith(repo + "/")) return true;
	try {
		const common = execFileSync("git", ["rev-parse", "--git-common-dir"], { cwd, encoding: "utf8" }).trim();
		return norm(resolve(cwd, common)) === repo + "/.git";
	} catch {
		return false;
	}
}

export function block(hook, reason) {
	process.stderr.write(`Blocked by ${hook}: ${reason}\n`);
	process.exit(2);
}

// The run marker (ADR 0030): `<git-common-dir>/milestone-run.json`, shared by the main checkout and every worktree. Its
// presence means a milestone run is active; it holds { milestone, branch, epic, tracking }. The user-level copies find
// it from `--repo`; tests point GUARD_RUN_MARKER at a file of their own.
export const MARKER_NAME = "milestone-run.json";

export function markerPath(cwd = process.cwd()) {
	if (process.env.GUARD_RUN_MARKER) return resolve(process.env.GUARD_RUN_MARKER);
	const i = process.argv.indexOf("--repo");
	if (i >= 0 && process.argv[i + 1]) return join(resolve(process.argv[i + 1]), ".git", MARKER_NAME);
	try {
		const common = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], {
			cwd,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		});
		return join(common.trim(), MARKER_NAME);
	} catch {
		return "";
	}
}

// The active run, or null. A marker that doesn't parse still counts as active (the run-only guards stay on), with no
// branch, so no self-merge is allowed.
export function activeRun(cwd) {
	const path = markerPath(cwd);
	if (!path || !existsSync(path)) return null;
	try {
		const run = JSON.parse(readFileSync(path, "utf8"));
		return run && typeof run === "object" ? run : {};
	} catch {
		return {};
	}
}

// Files that configure the agent, its permissions, CI or the secret scan, and the run marker: Claude must not change
// them during a milestone run (ADR 0030). A predicate on a repo-relative or absolute path.
const GUARDRAIL_FILES = new Set(["claude.md", "claude.local.md", ".mcp.json", ".claude.json", ".gitleaksignore", ".gitleaks.toml", MARKER_NAME]);
export function isGuardrailPath(p) {
	const parts = String(p).replace(/\\/g, "/").toLowerCase().split("/");
	return parts.includes(".claude") || parts.includes(".github") || GUARDRAIL_FILES.has(parts.at(-1)) || isEnvFile(p);
}

// `.env`, `.env.local` and the like, but not `.env.example`.
export function isEnvFile(p) {
	const base = String(p).replace(/\\/g, "/").split("/").pop();
	return /^\.env(\..+)?$/i.test(base) && !/^\.env\.example$/i.test(base);
}

// Plan-mode files under ~/.claude/plans/ are Claude's own notes, not configuration: writable even during a run.
export function isPlanFile(p) {
	const norm = (x) => resolve(String(x)).replace(/\\/g, "/").toLowerCase();
	return norm(p).startsWith(norm(join(homedir(), ".claude", "plans")) + "/");
}
