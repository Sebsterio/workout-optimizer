// Tests for the guard hooks: `node --test ".claude/hooks/*.test.mjs"` (also run by the CI `hooks` job).
// Each case pipes a PreToolUse payload into the hook and checks the exit code: 0 allows, 2 blocks.
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..");
const tmp = mkdtempSync(join(tmpdir(), "guards-"));

function run(hook, payload, env = {}, args = []) {
	const r = spawnSync(process.execPath, [join(here, hook), ...args], {
		input: JSON.stringify({ cwd: repo, ...payload }),
		encoding: "utf8",
		env: { ...process.env, ...env },
	});
	return { code: r.status, stderr: r.stderr };
}
const bash = (command) => ({ tool_name: "Bash", tool_input: { command } });

test("guard-push: blocks pushes to protected branches and force pushes", () => {
	for (const cmd of [
		"git push origin main",
		"git push origin HEAD:main",
		"git push origin feat/x:m4",
		"git push origin m4",
		"git push origin :m4",
		"git push --force origin feat/x",
		"git push -f origin feat/x",
		"git push origin +feat/x",
	]) {
		assert.equal(run("guard-push.mjs", bash(cmd)).code, 2, cmd);
	}
	for (const cmd of ["git push origin feat/m4-1-workspaces", "git push -u origin chore/x", "git status"]) {
		assert.equal(run("guard-push.mjs", bash(cmd)).code, 0, cmd);
	}
});

const SHA = "0123456789abcdef0123456789abcdef01234567";
function fixture(name, { base = "m4", files = ["client/src/App.jsx"], ci = "SUCCESS", state = "OPEN", isDraft = false } = {}) {
	const path = join(tmp, `${name}.json`);
	writeFileSync(
		path,
		JSON.stringify({
			pr: { number: 7, state, isDraft, baseRefName: base, headRefOid: SHA, statusCheckRollup: [{ name: "ci-pass", conclusion: ci }] },
			files,
		}),
	);
	return { GUARD_MERGE_FIXTURE: path };
}
const merge = (extra = "") => bash(`gh pr merge 7 --squash --match-head-commit ${SHA.slice(0, 12)} ${extra}`);

test("guard-merge: allows a green, guardrail-free squash into m4", () => {
	assert.equal(run("guard-merge.mjs", merge("--delete-branch"), fixture("ok")).code, 0);
});

test("guard-merge: allows a green docs/tests-only squash into main", () => {
	const env = fixture("docs", { base: "main", files: ["docs/STATUS.md", "test/api/auth.test.js", "README.md"] });
	assert.equal(run("guard-merge.mjs", merge(), env).code, 0);
});

test("guard-merge: blocks everything else", () => {
	const cases = [
		["app code into main", merge(), fixture("main-code", { base: "main" })],
		["CLAUDE.md into main", merge(), fixture("main-claude", { base: "main", files: ["CLAUDE.md"] })],
		["guardrail into m4", merge(), fixture("m4-claude", { files: ["src/a.ts", ".claude/settings.json"] })],
		["ci.yml into m4", merge(), fixture("m4-ci", { files: [".github/workflows/ci.yml"] })],
		["red CI", merge(), fixture("red", { ci: "FAILURE" })],
		["pending CI", merge(), fixture("pending", { ci: "" })],
		["closed PR", merge(), fixture("closed", { state: "CLOSED" })],
		["draft PR", merge(), fixture("draft", { isDraft: true })],
		["--admin", merge("--admin"), fixture("admin")],
		["--auto", merge("--auto"), fixture("auto")],
		["merge commit", bash(`gh pr merge 7 --merge --match-head-commit ${SHA}`), fixture("mc")],
		["no method", bash(`gh pr merge 7 --match-head-commit ${SHA}`), fixture("nm")],
		["no head sha", bash("gh pr merge 7 --squash"), fixture("nosha")],
		["wrong head sha", bash("gh pr merge 7 --squash --match-head-commit fedcba9876"), fixture("wrongsha")],
	];
	for (const [name, payload, env] of cases) assert.equal(run("guard-merge.mjs", payload, env).code, 2, name);
});

test("guard-merge: blocks repo-admin commands and API writes, allows reads", () => {
	for (const cmd of [
		"gh api -X PUT repos/o/r/pulls/7/merge",
		"gh api repos/o/r/rulesets -f name=x",
		"gh api --method=DELETE repos/o/r/git/refs/heads/m4",
		"gh api graphql -f query='mutation { mergePullRequest(input:{}) { clientMutationId } }'",
		"gh repo edit --enable-auto-merge",
		"gh secret set X",
		"gh auth token",
		"gh ruleset delete 1",
	]) {
		assert.equal(run("guard-merge.mjs", bash(cmd)).code, 2, cmd);
	}
	for (const cmd of [
		"gh api repos/o/r/pulls/7/files --paginate",
		"gh api graphql -f query='{ viewer { login } }'",
		"gh api -X GET repos/o/r/rulesets",
		"gh pr view 7 --json files",
		"gh issue comment 87 --body done",
		"gh ruleset list",
	]) {
		assert.equal(run("guard-merge.mjs", bash(cmd)).code, 0, cmd);
	}
});

test("guard-edit: blocks edits to guardrail files and reads of .env", () => {
	const edit = (file_path, tool_name = "Edit") => ({ tool_name, tool_input: { file_path } });
	for (const p of [".claude/settings.json", `${repo}/.claude/hooks/guard-push.mjs`, "CLAUDE.md", "server/CLAUDE.md", ".github/workflows/ci.yml", ".env", "server/.env.local", "C:/Users/x/.claude/settings.json"]) {
		assert.equal(run("guard-edit.mjs", edit(p)).code, 2, p);
	}
	for (const p of ["server/app.js", ".env.example", "docs/STATUS.md", "claude.mdx"]) {
		assert.equal(run("guard-edit.mjs", edit(p)).code, 0, p);
	}
	assert.equal(run("guard-edit.mjs", edit(".env", "Read")).code, 2);
	assert.equal(run("guard-edit.mjs", edit(".claude/settings.json", "Read")).code, 0);
});

test("guard-edit: shell commands", () => {
	for (const cmd of [
		"cat .env",
		"Get-Content server\\.env",
		"cp .env.example .env",
		"echo x >> .claude/settings.json",
		"sed -i 's/a/b/' CLAUDE.md",
		"rm -rf .github",
		"git checkout main -- .claude/hooks/guard-push.mjs",
		"node -e \"require('fs').writeFileSync('.claude/settings.json','{}')\"",
		"Set-Content -Path .claude\\settings.json -Value x",
	]) {
		assert.equal(run("guard-edit.mjs", bash(cmd)).code, 2, cmd);
	}
	for (const cmd of [
		"cat .env.example",
		"cat .claude/settings.json",
		"git diff main -- .claude/ CLAUDE.md",
		"grep -rn process.env server",
		"git commit -m 'docs: mention CLAUDE.md'",
		"npm test",
		"node --test .claude/hooks/guards.test.mjs",
	]) {
		assert.equal(run("guard-edit.mjs", bash(cmd)).code, 0, cmd);
	}
});

test("--repo limits each hook to this repo", () => {
	for (const [hook, cmd] of [
		["guard-edit.mjs", "cat .env"],
		["guard-push.mjs", "git push origin main"],
		["guard-merge.mjs", "gh repo edit --enable-auto-merge"],
	]) {
		assert.equal(run(hook, { ...bash(cmd), cwd: tmp }, {}, ["--repo", repo]).code, 0, `${hook} outside the repo`);
		assert.equal(run(hook, bash(cmd), {}, ["--repo", repo]).code, 2, `${hook} inside the repo`);
	}
});

// Bypasses and false positives found by the adversarial review of PR #105.
test("review fixes: merge and admin bypasses are blocked", () => {
	const ok = fixture("review-ok");
	for (const cmd of [
		`gh pr edit 7 --base main; gh pr merge 7 --squash --match-head-commit ${SHA}`,
		`gh pr merge 7 --squash --match-head-commit ${SHA} && echo done`,
		"bash -c 'gh pr merge 7 --admin'",
		'cmd /c "gh pr merge 7 --admin --merge"',
		"Start-Process gh -ArgumentList 'pr merge 7 --admin'",
		"bash <<'EOF'\ngh pr merge 7 --admin\nEOF",
		"gh pr edit 7 --base main",
		"gh pr edit 7 -B master",
		"gh api graphql --input body.json",
		"gh api graphql -F query=@q.graphql",
		'gh api graphql -f query="$(cat m.gql)"',
		"gh api -iXDELETE repos/o/r/git/refs/heads/m4",
		"gh alias set mm 'pr merge'",
		"gh extension install someone/gh-x",
		"gh auth status --show-token",
		"git credential fill",
		"curl -X POST -H 'Authorization: token x' https://api.github.com/repos/o/r/pulls/7/merge",
		"Invoke-RestMethod -Method Put https://api.github.com/repos/o/r/pulls/7/merge",
	]) {
		assert.equal(run("guard-merge.mjs", bash(cmd), ok).code, 2, cmd);
	}
	for (const cmd of [
		"gh pr edit 7 --base m4",
		"gh pr edit 7 --add-label fixed-in-m4",
		"gh auth status",
		"gh pr create --base m4 --body-file - <<'EOF'\nMerged with gh pr merge 7 --squash --admin later\nEOF",
	]) {
		assert.equal(run("guard-merge.mjs", bash(cmd), ok).code, 0, cmd);
	}
	assert.equal(run("guard-push.mjs", bash("bash -c 'git push origin main'")).code, 2, "nested push");
});

test("review fixes: more guardrail files, fewer false positives", () => {
	const edit = (file_path) => ({ tool_name: "Write", tool_input: { file_path } });
	for (const p of [".mcp.json", "CLAUDE.local.md", ".gitleaksignore", ".gitleaks.toml", "C:/Users/x/.claude.json"]) {
		assert.equal(run("guard-edit.mjs", edit(p)).code, 2, p);
	}
	for (const cmd of ["cat > .env <<'EOF'\nX=1\nEOF", "echo x > .mcp.json"]) {
		assert.equal(run("guard-edit.mjs", bash(cmd)).code, 2, cmd);
	}
	for (const cmd of [
		'git commit -m "fix: load JWT_SECRET from .env in tests"',
		'gh pr create --title "x" --body "Reads TRUST_PROXY_HOPS from .env"',
		"gh issue comment 104 --body-file - <<'EOF'\nPlease add Read(./**/.env.staging) to the denies\nEOF",
		"type CLAUDE.md",
		"find .claude -name '*.mjs'",
		"sed -n 1,5p .github/workflows/ci.yml",
	]) {
		assert.equal(run("guard-edit.mjs", bash(cmd)).code, 0, cmd);
	}
});
