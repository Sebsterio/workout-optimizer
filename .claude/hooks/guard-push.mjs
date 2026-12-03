#!/usr/bin/env node
// PreToolUse hook (Bash and PowerShell): blocks pushes to main/master/m4 and force-pushes before they reach the network.
// `m4` is the M4 integration branch (ADR 0028): it changes only through merged PRs.
// Exit 2 blocks the call and shows stderr to Claude. Any parse failure allows the call (the rulesets are the backstop).
import { execFileSync } from "node:child_process";
import { inScope } from "./lib.mjs";

const PROTECTED = new Set(["main", "master", "m4"]);
const OPTS_WITH_VALUE = new Set(["-o", "--push-option", "--repo", "--receive-pack", "--exec"]);

function readStdin() {
	return new Promise((resolve) => {
		let data = "";
		process.stdin.setEncoding("utf8");
		process.stdin.on("data", (c) => (data += c));
		process.stdin.on("end", () => resolve(data));
	});
}

// Split on shell separators, then tokenize with simple quote handling.
function segments(command) {
	return command.split(/&&|\|\||[;|\n]/).map(tokenize).filter((t) => t.length);
}

function tokenize(s) {
	const out = [];
	const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
	let m;
	while ((m = re.exec(s))) out.push(m[1] ?? m[2] ?? m[3]);
	return out;
}

function currentBranch(cwd) {
	try {
		return execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd, encoding: "utf8" }).trim();
	} catch {
		return "";
	}
}

const isProtected = (ref) => PROTECTED.has(ref.replace(/^\+/, "").replace(/^refs\/heads\//, ""));

// Returns a reason string if this git-push token list must be blocked, else "".
function check(tokens, branch) {
	const gitIdx = tokens.findIndex((t) => /(^|[\\/])git(\.exe)?$/i.test(t));
	if (gitIdx < 0) return "";
	const pushIdx = tokens.indexOf("push", gitIdx + 1);
	if (pushIdx < 0) return "";

	const positional = [];
	for (let i = pushIdx + 1; i < tokens.length; i++) {
		const t = tokens[i];
		if (OPTS_WITH_VALUE.has(t)) {
			i++;
			continue;
		}
		if (/^--force/.test(t)) return `force-push (${t}) is not allowed`;
		if (t === "--mirror" || t === "--all") return `${t} would push protected branches`;
		if (/^-[a-zA-Z]+$/.test(t) && t.includes("f")) return `force-push (${t}) is not allowed`;
		if (t.startsWith("-")) continue;
		positional.push(t);
	}

	const refspecs = positional.slice(1); // first positional is the remote
	if (refspecs.length === 0) {
		return PROTECTED.has(branch) ? `bare push while on ${branch}` : "";
	}
	for (const spec of refspecs) {
		if (spec.startsWith("+")) return `force refspec (${spec}) is not allowed`;
		// "src:dst" pushes src to dst; ":dst" deletes dst; a bare ref pushes to the same name.
		let dst = spec.includes(":") ? spec.slice(spec.indexOf(":") + 1) : spec;
		if (dst === "HEAD") dst = branch;
		if (isProtected(dst)) return `push to ${dst} is not allowed; open a PR instead`;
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
	const command = input?.tool_input?.command;
	if (typeof command !== "string" || !/\bpush\b/.test(command) || !inScope(input.cwd || process.cwd())) process.exit(0);

	const branch = currentBranch(input.cwd || process.cwd());
	for (const tokens of segments(command)) {
		const reason = check(tokens, branch);
		if (reason) {
			process.stderr.write(`Blocked by .claude/hooks/guard-push.mjs: ${reason}. All work goes through PRs (CLAUDE.md).\n`);
			process.exit(2);
		}
	}
	process.exit(0);
}

main();
