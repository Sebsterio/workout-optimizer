#!/usr/bin/env node
// PreToolUse hook (Bash and PowerShell), always on: enforces the merge policy of ADR 0011 and ADR 0030, and blocks
// repo-admin commands and ways around them. Exit 2 blocks the call and shows stderr to Claude.
//
// `gh pr merge` is allowed only when all of these hold (anything else is merged by the user):
//   - it is the whole command (nothing chained before or after it);
//   - squash, with --match-head-commit <sha> equal to the PR's head, and no --admin or --auto;
//   - the PR is open, not a draft, and its `ci-pass` check succeeded;
//   - no changed file is a guardrail path (lib.mjs);
//   - into `main`: every changed file is docs (*.md, docs/**) or a test file;
//   - into any other branch: it is the active milestone run's integration branch (the marker, lib.mjs activeRun).
// When the PR can't be read, or the hook itself fails, the call is blocked (fail closed).
//
// Also blocked: gh api writes (except creating or editing a milestone) and GraphQL mutations (including queries read
// from files), changing a PR's base to main, gh aliases and extensions, repo/secret/variable/auth/ruleset/workflow admin, reading the token, and calling
// api.github.com with curl or Invoke-RestMethod.
//
// Tests set GUARD_MERGE_FIXTURE to a JSON file with { pr, files } instead of calling gh.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { activeRun, block, exeName, ghIndex, inScope, isGuardrailPath, readStdin, segments } from "./lib.mjs";

const HOOK = ".claude/hooks/guard-merge.mjs";
const TAIL = "Don't retry in another form; if it's needed, ask the user (ADR 0030).";
const MERGE_VALUE_FLAGS = new Set(["-t", "--subject", "-b", "--body", "-F", "--body-file", "-R", "--repo", "-A", "--author-email", "--match-head-commit"]);
const RELEVANT = /\bgh\b|credential|api\.github\.com|\bcurl\b|invoke-restmethod|invoke-webrequest|\biwr\b|\birm\b/i;

const isDocOrTest = (f) => {
	const p = f.replace(/\\/g, "/");
	const base = p.split("/").pop();
	return (
		p.endsWith(".md") ||
		p.startsWith("docs/") ||
		p.startsWith("test/") ||
		p.startsWith("client/test/") ||
		p.includes("/__tests__/") ||
		/\.(test|spec)\.[cm]?[jt]sx?$/.test(base)
	);
};

function gh(args, cwd) {
	return execFileSync("gh", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function loadPr(selector, repo, cwd) {
	if (process.env.GUARD_MERGE_FIXTURE) return JSON.parse(readFileSync(process.env.GUARD_MERGE_FIXTURE, "utf8"));
	const repoArgs = repo ? ["-R", repo] : [];
	const pr = JSON.parse(
		gh(["pr", "view", ...(selector ? [selector] : []), ...repoArgs, "--json", "number,state,isDraft,baseRefName,headRefOid,statusCheckRollup"], cwd),
	);
	const endpoint = `repos/${repo || "{owner}/{repo}"}/pulls/${pr.number}/files`;
	const files = gh(["api", endpoint, "--paginate", "--jq", ".[] | .filename, (.previous_filename // empty)"], cwd)
		.split("\n")
		.map((s) => s.trim())
		.filter(Boolean);
	return { pr, files };
}

function ciPassed(rollup) {
	const runs = (rollup || []).filter((c) => (c.name || c.context) === "ci-pass");
	return runs.length > 0 && runs.every((c) => (c.conclusion || c.state) === "SUCCESS");
}

// Splits `--flag=value` and glued short flags such as `-Rowner/repo` into [flag, value].
function splitFlag(t) {
	if (t.startsWith("--") && t.includes("=")) return [t.slice(0, t.indexOf("=")), t.slice(t.indexOf("=") + 1)];
	if (/^-[A-Za-z].+/.test(t) && MERGE_VALUE_FLAGS.has(t.slice(0, 2))) return [t.slice(0, 2), t.slice(2)];
	return [t, undefined];
}

function checkMerge(args, cwd) {
	let selector = "";
	let repo = "";
	let sha = "";
	let squash = false;
	for (let i = 0; i < args.length; i++) {
		const t = args[i];
		const [flag, inline] = splitFlag(t);
		if (flag === "--admin") return "--admin bypasses the rules; the user merges this PR";
		if (flag === "--auto") return "--auto merges later without these checks; merge when ci-pass is green instead";
		if (flag === "--disable-auto") return "";
		if (flag === "-m" || flag === "--merge" || flag === "-r" || flag === "--rebase") return "only squash merges are allowed (--squash)";
		if (/^-[a-zA-Z]{2,}$/.test(t)) return `write short flags separately (${t})`;
		if (flag === "-s" || flag === "--squash") squash = true;
		if (MERGE_VALUE_FLAGS.has(flag)) {
			const v = inline ?? args[++i] ?? "";
			if (flag === "-R" || flag === "--repo") repo = v;
			if (flag === "--match-head-commit") sha = v;
			continue;
		}
		if (!t.startsWith("-") && !selector) selector = t;
	}
	if (!squash) return "merge with --squash";
	if (!sha) return "pass --match-head-commit <head sha> so the merge is of the commit CI checked";

	let data;
	try {
		data = loadPr(selector, repo, cwd);
	} catch (e) {
		return `couldn't read the PR to check the merge policy (${String(e.message || e).split("\n")[0]})`;
	}
	const { pr, files } = data;
	if (pr.state !== "OPEN") return `PR #${pr.number} is ${pr.state}`;
	if (pr.isDraft) return `PR #${pr.number} is a draft`;
	if (!pr.headRefOid || sha.length < 7 || !pr.headRefOid.startsWith(sha)) {
		return `--match-head-commit ${sha} isn't the head of PR #${pr.number} (${pr.headRefOid})`;
	}
	if (!ciPassed(pr.statusCheckRollup)) return `ci-pass hasn't succeeded on PR #${pr.number}`;
	if (!files.length) return `PR #${pr.number} lists no changed files`;

	const guardrail = files.filter(isGuardrailPath);
	if (guardrail.length) {
		return `PR #${pr.number} changes guardrail files (${guardrail.join(", ")}); the user reviews and merges it`;
	}
	if (pr.baseRefName === "main" || pr.baseRefName === "master") {
		const other = files.filter((f) => !isDocOrTest(f));
		if (other.length) {
			return `PR #${pr.number} into ${pr.baseRefName} changes more than docs and tests (${other.slice(0, 5).join(", ")}${other.length > 5 ? ", …" : ""}); the user merges it (ADR 0011)`;
		}
		return "";
	}
	const run = activeRun(cwd);
	// Only a run/** branch: outside a run nothing guards the marker, so it can't widen the rule to any branch.
	if (!run?.branch || !String(run.branch).startsWith("run/") || pr.baseRefName !== run.branch) {
		const active = run?.branch ? `the active run's branch is ${run.branch}` : "no milestone run is active";
		return `PR #${pr.number} goes into ${pr.baseRefName}, and ${active}; the user merges it (ADR 0030)`;
	}
	return "";
}

function checkApi(args) {
	let method = "";
	let hasFields = false;
	let fromFile = false;
	let mutation = false;
	let endpoint = "";
	const field = (v = "") => {
		hasFields = true;
		if (/mutation/i.test(v)) mutation = true;
		if (/=@|^@|\$/.test(v)) fromFile = true;
	};
	for (let i = 0; i < args.length; i++) {
		const t = args[i];
		if (t === "-X" || t === "--method") method = (args[++i] || "").toUpperCase();
		else if (t.startsWith("--method=")) method = t.slice(9).toUpperCase();
		else if (/^-[A-Za-z]*X[A-Za-z]+$/.test(t)) method = t.slice(t.indexOf("X") + 1).toUpperCase();
		else if (t === "--input" || t.startsWith("--input=")) {
			hasFields = true;
			fromFile = true;
			if (t === "--input") i++;
		} else if (["-f", "-F", "--field", "--raw-field"].includes(t)) field(args[++i]);
		else if (/^(-f|-F)./.test(t) || /^--(field|raw-field)=/.test(t)) field(t);
		else if (!t.startsWith("-") && !endpoint) endpoint = t;
	}
	if (endpoint === "graphql") {
		if (fromFile) return "gh api graphql with a query from a file, stdin or a variable can't be checked; write the query inline";
		return mutation ? "GraphQL mutations through gh api are not allowed" : "";
	}
	const effective = method || (hasFields ? "POST" : "GET");
	// Milestones are routine (CLAUDE.md) and gh has no subcommand for them: allow creating and editing one, with the
	// body inline. Deleting one, and every other write, stays blocked.
	if (!fromFile && effective === "POST" && /^\/?repos\/[^/]+\/[^/]+\/milestones$/.test(endpoint)) return "";
	if (!fromFile && effective === "PATCH" && /^\/?repos\/[^/]+\/[^/]+\/milestones\/\d+$/.test(endpoint)) return "";
	return effective === "GET" ? "" : `gh api ${effective} calls are not allowed; use a gh subcommand (pr, issue, label, run)`;
}

const BLOCKED_SUBCOMMANDS = {
	repo: ["edit", "delete", "rename", "archive", "unarchive"],
	secret: ["set", "delete", "remove"],
	variable: ["set", "delete", "remove"],
	auth: ["token", "login", "logout", "refresh", "switch", "setup-git"],
	workflow: ["enable", "disable"],
	ruleset: ["create", "edit", "delete"],
	alias: ["set", "import"],
	extension: ["install", "upgrade", "exec"],
	ext: ["install", "upgrade", "exec"],
};

function checkGh(tokens, cwd, alone) {
	const g = ghIndex(tokens);
	if (g < 0) return "";
	// Skip gh's own leading flags such as `-R owner/repo`.
	let rest = tokens.slice(g + 1);
	const lead = [];
	while (rest[0]?.startsWith("-")) {
		const n = ["-R", "--repo"].includes(rest[0]) ? 2 : 1;
		lead.push(...rest.slice(0, n));
		rest = rest.slice(n);
	}
	const [cmd, sub, ...args] = rest;
	if (cmd === "pr" && sub === "merge") {
		if (!alone) return "run gh pr merge on its own, with nothing chained before or after it";
		return checkMerge(lead.concat(args), cwd);
	}
	if (cmd === "pr" && sub === "edit") {
		for (let i = 0; i < args.length; i++) {
			const [flag, inline] = args[i].startsWith("--base=") ? ["--base", args[i].slice(7)] : /^-B./.test(args[i]) ? ["-B", args[i].slice(2)] : [args[i]];
			if ((flag === "--base" || flag === "-B") && /^(main|master)$/.test(inline ?? args[i + 1] ?? "")) {
				return "retargeting a PR to main is the user's call";
			}
		}
	}
	if (cmd === "auth" && sub === "status" && args.some((a) => a === "--show-token" || a === "-t")) return "printing the GitHub token is not allowed";
	if (cmd === "api") return checkApi([sub, ...args].filter((x) => x !== undefined));
	if (BLOCKED_SUBCOMMANDS[cmd]?.includes(sub)) return `gh ${cmd} ${sub} changes repo, account or gh settings; the user does that`;
	return "";
}

function checkOther(tokens) {
	const exe = exeName(tokens[0] || "");
	if (exe === "git" && tokens.slice(1).find((t) => !t.startsWith("-")) === "credential") return "git credential reads or changes stored credentials";
	if (["curl", "wget", "invoke-restmethod", "invoke-webrequest", "iwr", "irm"].includes(exe) && tokens.some((t) => /api\.github\.com/i.test(t))) {
		return "call the GitHub API through gh, not curl or Invoke-RestMethod";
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
	if (typeof command !== "string" || !RELEVANT.test(command)) process.exit(0);
	try {
		if (!inScope(input.cwd || process.cwd(), command)) process.exit(0);
		const segs = segments(command);
		for (const tokens of segs) {
			const reason = checkGh(tokens, input.cwd || process.cwd(), segs.length === 1) || checkOther(tokens);
			if (reason) block(HOOK, `${reason}. ${TAIL}`);
		}
	} catch (e) {
		block(HOOK, `the hook failed (${String(e?.message || e).split("\n")[0]}), so the command is blocked. ${TAIL}`);
	}
	process.exit(0);
}

main();
