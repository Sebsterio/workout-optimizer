// Shared helpers for the guard hooks. No dependencies: the hooks also run from a copy outside the repo (ADR 0028).
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

export function readStdin() {
	return new Promise((resolve) => {
		let data = "";
		process.stdin.setEncoding("utf8");
		process.stdin.on("data", (c) => (data += c));
		process.stdin.on("end", () => resolve(data));
	});
}

// Split a shell command on separators, then tokenize each part with simple quote handling. Good enough for the commands
// Claude writes; anything cleverer is the reason the rulesets and the final review exist.
export function segments(command) {
	return command.split(/&&|\|\||[;|\n]/).map(tokenize).filter((t) => t.length);
}

export function tokenize(s) {
	const out = [];
	const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
	let m;
	while ((m = re.exec(s))) out.push(m[1] ?? m[2] ?? m[3]);
	return out;
}

// Index of the `gh` executable in a token list, or -1.
export const ghIndex = (tokens) => tokens.findIndex((t) => /(^|[\\/])gh(\.exe)?$/i.test(t));

// `--repo <path>` on the hook's command line limits it to sessions working in that repo or one of its worktrees. The
// user-level copies are registered with it (ADR 0028), so they don't affect other projects. Without it, always in scope.
export function inScope(cwd) {
	const i = process.argv.indexOf("--repo");
	if (i < 0) return true;
	const norm = (p) => resolve(p).replace(/\\/g, "/").toLowerCase();
	const repo = norm(process.argv[i + 1] || "");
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

// Paths Claude must not change during the M4 run (ADR 0028), as a predicate on a repo-relative or absolute path.
export function isGuardrailPath(p) {
	const parts = String(p).replace(/\\/g, "/").toLowerCase().split("/");
	return (
		parts.includes(".claude") || parts.includes(".github") || parts.at(-1) === "claude.md" || isEnvFile(p)
	);
}

// `.env`, `.env.local` and the like, but not `.env.example`.
export function isEnvFile(p) {
	const base = String(p).replace(/\\/g, "/").split("/").pop();
	return /^\.env(\..+)?$/i.test(base) && !/^\.env\.example$/i.test(base);
}
