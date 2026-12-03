#!/usr/bin/env node
// PreToolUse hook (Bash and PowerShell): enforces the merge policy of ADR 0011 and ADR 0028, and blocks repo-admin
// commands. Exit 2 blocks the call and shows stderr to Claude.
//
// `gh pr merge` is allowed only when all of these hold (anything else is merged by the user):
//   - squash, with --match-head-commit <sha> equal to the PR's head, and no --admin or --auto;
//   - the PR is open, not a draft, and its `ci-pass` check succeeded;
//   - into `main`: every changed file is docs (*.md, docs/**) or a test file, and none is a guardrail path;
//   - into any other branch (the `m4` integration branch): no changed file is a guardrail path
//     (.claude/**, .github/**, CLAUDE.md, .env files).
// When the PR can't be read, the merge is blocked (fail closed).
//
// Tests set GUARD_MERGE_FIXTURE to a JSON file with { pr, files } instead of calling gh.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { block, ghIndex, inScope, isGuardrailPath, readStdin, segments } from "./lib.mjs";

const HOOK = ".claude/hooks/guard-merge.mjs";
const MERGE_VALUE_FLAGS = new Set(["-t", "--subject", "-b", "--body", "-F", "--body-file", "-R", "--repo", "-A", "--author-email", "--match-head-commit"]);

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

function checkMerge(args, cwd) {
	let selector = "";
	let repo = "";
	let sha = "";
	let squash = false;
	for (let i = 0; i < args.length; i++) {
		const t = args[i];
		const [flag, inline] = t.startsWith("--") && t.includes("=") ? [t.slice(0, t.indexOf("=")), t.slice(t.indexOf("=") + 1)] : [t, undefined];
		if (flag === "--admin") return "--admin bypasses the rules; the user merges this PR";
		if (flag === "--auto") return "--auto merges later without these checks; merge when ci-pass is green instead";
		if (flag === "--disable-auto") return "";
		if (flag === "-m" || flag === "--merge" || flag === "-r" || flag === "--rebase") return "only squash merges are allowed (--squash)";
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
	if (!pr.headRefOid || !pr.headRefOid.startsWith(sha) || sha.length < 7) {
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
	}
	return "";
}

function checkApi(args) {
	let method = "";
	let hasFields = false;
	let mutation = false;
	let endpoint = "";
	for (let i = 0; i < args.length; i++) {
		const t = args[i];
		if (t === "-X" || t === "--method") method = (args[++i] || "").toUpperCase();
		else if (/^-X[A-Za-z]+$/.test(t)) method = t.slice(2).toUpperCase();
		else if (t.startsWith("--method=")) method = t.slice(9).toUpperCase();
		else if (["-f", "-F", "--field", "--raw-field", "--input"].includes(t)) {
			hasFields = true;
			if (/mutation/i.test(args[i + 1] || "")) mutation = true;
			i++;
		} else if (/^(-f|-F|--field=|--raw-field=|--input=)/.test(t)) {
			hasFields = true;
			if (/mutation/i.test(t)) mutation = true;
		} else if (!t.startsWith("-") && !endpoint) endpoint = t;
	}
	if (endpoint === "graphql") return mutation ? "GraphQL mutations through gh api are not allowed" : "";
	const effective = method || (hasFields ? "POST" : "GET");
	return effective === "GET" ? "" : `gh api ${effective} calls are not allowed; use a gh subcommand (pr, issue, label, run)`;
}

const BLOCKED_SUBCOMMANDS = {
	repo: ["edit", "delete", "rename", "archive", "unarchive"],
	secret: ["set", "delete", "remove"],
	variable: ["set", "delete", "remove"],
	auth: ["token", "login", "logout", "refresh", "switch"],
	workflow: ["enable", "disable"],
	ruleset: ["create", "edit", "delete"],
};

function check(tokens, cwd) {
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
	if (cmd === "pr" && sub === "merge") return checkMerge(lead.concat(args), cwd);
	if (cmd === "api") return checkApi([sub, ...args].filter((x) => x !== undefined));
	if (BLOCKED_SUBCOMMANDS[cmd]?.includes(sub)) return `gh ${cmd} ${sub} changes repo or account settings; the user does that`;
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
	if (typeof command !== "string" || !/\bgh\b/.test(command) || !inScope(input.cwd || process.cwd())) process.exit(0);
	for (const tokens of segments(command)) {
		const reason = check(tokens, input.cwd || process.cwd());
		if (reason) block(HOOK, `${reason}. Don't retry in another form; if it's needed, ask the user (ADR 0028).`);
	}
	process.exit(0);
}

main();
