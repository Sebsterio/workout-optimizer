// Tests for the guard hooks: `node --test ".claude/hooks/*.test.mjs"` (also run by the CI `hooks` job).
// Each case pipes a PreToolUse payload into the hook and checks the exit code: 0 allows, 2 blocks.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..', '..');
const tmp = mkdtempSync(join(tmpdir(), 'guards-'));

// No run is active unless a test passes the `active` marker: a real marker in this clone must not change the results.
const NO_RUN = { GUARD_RUN_MARKER: join(tmp, 'absent-marker.json') };
const markerFile = join(tmp, 'marker.json');
writeFileSync(markerFile, JSON.stringify({ milestone: 'M4b', branch: 'run/m4b', epic: 85, tracking: 150 }));
const active = { GUARD_RUN_MARKER: markerFile };

function run(hook, payload, env = {}, args = []) {
	const r = spawnSync(process.execPath, [join(here, hook), ...args], {
		input: JSON.stringify({ cwd: repo, ...payload }),
		encoding: 'utf8',
		env: { ...process.env, ...NO_RUN, ...env },
	});
	return { code: r.status, stderr: r.stderr, stdout: r.stdout };
}
const bash = (command) => ({ tool_name: 'Bash', tool_input: { command } });
const edit = (file_path, tool_name = 'Edit') => ({ tool_name, tool_input: { file_path } });

test('guard-push: blocks pushes to main and run/** branches, and force pushes', () => {
	for (const cmd of [
		'git push origin main',
		'git push origin HEAD:main',
		'git push origin feat/x:run/m4b',
		'git push origin run/m4b',
		'git push origin run/x',
		'git push origin :run/m4b',
		'git push origin --delete run/m4b',
		'git push origin main:refs/heads/run/m4b',
		'git push --force origin feat/x',
		'git push -f origin feat/x',
		'git push origin +feat/x',
		'git push --mirror origin',
	]) {
		assert.equal(run('guard-push.mjs', bash(cmd)).code, 2, cmd);
	}
	for (const cmd of ['git push origin feat/m4b-1-tokens', 'git push -u origin chore/x', 'git push origin feat/run-x', 'git status']) {
		assert.equal(run('guard-push.mjs', bash(cmd)).code, 0, cmd);
	}
});

const SHA = '0123456789abcdef0123456789abcdef01234567';
function fixture(name, { base = 'run/m4b', files = ['client/src/main.tsx'], ci = 'SUCCESS', state = 'OPEN', isDraft = false } = {}) {
	const path = join(tmp, `${name}.json`);
	writeFileSync(
		path,
		JSON.stringify({
			pr: { number: 7, state, isDraft, baseRefName: base, headRefOid: SHA, statusCheckRollup: [{ name: 'ci-pass', conclusion: ci }] },
			files,
		}),
	);
	return { GUARD_MERGE_FIXTURE: path };
}
const merge = (extra = '') => bash(`gh pr merge 7 --squash --match-head-commit ${SHA.slice(0, 12)} ${extra}`);

test("guard-merge: allows a green, guardrail-free squash into the active run's branch", () => {
	assert.equal(run('guard-merge.mjs', merge('--delete-branch'), { ...fixture('ok'), ...active }).code, 0);
});

test('guard-merge: a PR into a branch other than main needs an active run on that branch', () => {
	assert.equal(run('guard-merge.mjs', merge(), fixture('no-run')).code, 2, 'no marker');
	assert.equal(run('guard-merge.mjs', merge(), { ...fixture('other-run', { base: 'run/m5' }), ...active }).code, 2, 'another run branch');
	assert.equal(run('guard-merge.mjs', merge(), { ...fixture('feature', { base: 'feat/x' }), ...active }).code, 2, 'a feature branch');
	const broken = join(tmp, 'broken.json');
	writeFileSync(broken, '{not json');
	assert.equal(run('guard-merge.mjs', merge(), { ...fixture('broken'), GUARD_RUN_MARKER: broken }).code, 2, 'unreadable marker');
});

test('guard-merge: allows a green docs/tests-only squash into main', () => {
	const env = fixture('docs', { base: 'main', files: ['docs/STATUS.md', 'test/api/auth.test.js', 'README.md'] });
	assert.equal(run('guard-merge.mjs', merge(), env).code, 0);
	assert.equal(run('guard-merge.mjs', merge(), { ...env, ...active }).code, 0, 'during a run too');
});

test('guard-merge: blocks everything else', () => {
	const cases = [
		['app code into main', merge(), fixture('main-code', { base: 'main' })],
		['CLAUDE.md into main', merge(), fixture('main-claude', { base: 'main', files: ['CLAUDE.md'] })],
		['app code into main during a run', merge(), { ...fixture('main-code-run', { base: 'main' }), ...active }],
		['guardrail into the run branch', merge(), { ...fixture('run-claude', { files: ['src/a.ts', '.claude/settings.json'] }), ...active }],
		['ci.yml into the run branch', merge(), { ...fixture('run-ci', { files: ['.github/workflows/ci.yml'] }), ...active }],
		['red CI', merge(), fixture('red', { ci: 'FAILURE' })],
		['pending CI', merge(), fixture('pending', { ci: '' })],
		['closed PR', merge(), fixture('closed', { state: 'CLOSED' })],
		['draft PR', merge(), fixture('draft', { isDraft: true })],
		['--admin', merge('--admin'), fixture('admin')],
		['--auto', merge('--auto'), fixture('auto')],
		['merge commit', bash(`gh pr merge 7 --merge --match-head-commit ${SHA}`), fixture('mc')],
		['no method', bash(`gh pr merge 7 --match-head-commit ${SHA}`), fixture('nm')],
		['no head sha', bash('gh pr merge 7 --squash'), fixture('nosha')],
		['wrong head sha', bash('gh pr merge 7 --squash --match-head-commit fedcba9876'), fixture('wrongsha')],
	];
	for (const [name, payload, env] of cases) assert.equal(run('guard-merge.mjs', payload, { ...active, ...env }).code, 2, name);
});

test('guard-merge: blocks repo-admin commands and API writes, allows reads', () => {
	for (const cmd of [
		'gh api -X PUT repos/o/r/pulls/7/merge',
		'gh api repos/o/r/rulesets -f name=x',
		'gh api --method=DELETE repos/o/r/git/refs/heads/run/m4b',
		"gh api graphql -f query='mutation { mergePullRequest(input:{}) { clientMutationId } }'",
		'gh repo edit --enable-auto-merge',
		'gh secret set X',
		'gh auth token',
		'gh ruleset delete 1',
	]) {
		assert.equal(run('guard-merge.mjs', bash(cmd)).code, 2, cmd);
	}
	for (const cmd of [
		'gh api repos/o/r/pulls/7/files --paginate',
		"gh api graphql -f query='{ viewer { login } }'",
		'gh api -X GET repos/o/r/rulesets',
		'gh pr view 7 --json files',
		'gh issue comment 87 --body done',
		'gh ruleset list',
	]) {
		assert.equal(run('guard-merge.mjs', bash(cmd)).code, 0, cmd);
	}
});

test('guard-merge: allows creating and editing milestones, nothing else', () => {
	for (const cmd of [
		"gh api repos/o/r/milestones -f title='M6b: Performance pass' -f description=x",
		'gh api repos/:owner/:repo/milestones -f title=x',
		'gh api -X POST /repos/o/r/milestones -f title=x',
		'gh api -X PATCH repos/o/r/milestones/3 -f state=closed',
	]) {
		assert.equal(run('guard-merge.mjs', bash(cmd)).code, 0, cmd);
	}
	for (const cmd of [
		'gh api -X DELETE repos/o/r/milestones/3',
		'gh api -X PATCH repos/o/r/milestones -f title=x',
		'gh api -X POST repos/o/r/milestones/3 -f title=x',
		'gh api repos/o/r/milestones --input body.json',
		'gh api repos/o/r/milestones -F title=@t.txt',
		'gh api -X PUT repos/o/r/milestones/../pulls/7/merge',
		'gh api repos/o/r/milestones/../pulls/7/merge -f merge_method=squash',
		'gh api repos/o/r/milestones/3/labels -f name=x',
	]) {
		assert.equal(run('guard-merge.mjs', bash(cmd)).code, 2, cmd);
	}
});

test('guard-edit: .env files are blocked always, guardrail files only during a run', () => {
	const guardrail = [
		'.claude/settings.json',
		`${repo}/.claude/hooks/guard-push.mjs`,
		'CLAUDE.md',
		'server/CLAUDE.md',
		'.github/workflows/ci.yml',
		'C:/Users/x/.claude/settings.json',
		'.git/milestone-run.json',
	];
	for (const p of guardrail) {
		assert.equal(run('guard-edit.mjs', edit(p), active).code, 2, `${p} during a run`);
		assert.equal(run('guard-edit.mjs', edit(p)).code, 0, `${p} outside a run`);
	}
	for (const p of ['.env', 'server/.env.local', 'client/.env']) {
		assert.equal(run('guard-edit.mjs', edit(p)).code, 2, p);
		assert.equal(run('guard-edit.mjs', edit(p, 'Write'), active).code, 2, p);
	}
	for (const p of ['server/app.ts', '.env.example', 'docs/STATUS.md', 'claude.mdx', join(homedir(), '.claude', 'plans', 'plan.md')]) {
		assert.equal(run('guard-edit.mjs', edit(p), active).code, 0, p);
	}
	assert.equal(run('guard-edit.mjs', edit('.env', 'Read')).code, 2);
	assert.equal(run('guard-edit.mjs', edit('.claude/settings.json', 'Read'), active).code, 0);
});

test('guard-edit: shell commands', () => {
	const always = ['cat .env', 'Get-Content server\\.env', 'cp .env.example .env', "cat > .env <<'EOF'\nX=1\nEOF"];
	const duringRun = [
		'echo x >> .claude/settings.json',
		"sed -i 's/a/b/' CLAUDE.md",
		'rm -rf .github',
		'git checkout main -- .claude/hooks/guard-push.mjs',
		"node -e \"require('fs').writeFileSync('.claude/settings.json','{}')\"",
		'Set-Content -Path .claude\\settings.json -Value x',
		'node .claude/hooks/run.mjs end',
		'node .claude/hooks/run.mjs start',
		'rm .git/milestone-run.json',
		'echo x > .mcp.json',
	];
	for (const cmd of always) {
		assert.equal(run('guard-edit.mjs', bash(cmd)).code, 2, cmd);
		assert.equal(run('guard-edit.mjs', bash(cmd), active).code, 2, `${cmd} during a run`);
	}
	for (const cmd of duringRun) {
		assert.equal(run('guard-edit.mjs', bash(cmd), active).code, 2, `${cmd} during a run`);
		assert.equal(run('guard-edit.mjs', bash(cmd)).code, 0, `${cmd} outside a run`);
	}
	for (const cmd of [
		'cat .env.example',
		'cat .claude/settings.json',
		'git diff main -- .claude/ CLAUDE.md',
		'grep -rn process.env server',
		"git commit -m 'docs: mention CLAUDE.md'",
		'npm test',
		'node --test .claude/hooks/guards.test.mjs',
		'node .claude/hooks/run.mjs status',
	]) {
		assert.equal(run('guard-edit.mjs', bash(cmd), active).code, 0, cmd);
	}
});

// The M4 run's false positives (LOG.md): a .env in a search pattern, and a quoted `|` in a grep pattern.
test('guard-edit: a .env in a search pattern is not a file', () => {
	for (const cmd of [
		'grep -rn "\\.env" server',
		"rg -n '.env' docs",
		"rg -e '.env' -n docs",
		'git grep -n ".env" -- server',
		"Select-String -Pattern '.env' -Path README.md",
		"grep -c '.env' docs/LOG.md",
		"grep -A 2 -n '.env' README.md | head -5",
	]) {
		assert.equal(run('guard-edit.mjs', bash(cmd)).code, 0, cmd);
	}
	for (const cmd of [
		'grep KEY .env',
		'grep -n KEY server/.env.local',
		'rg -e KEY .env',
		"rg -g '.env*' KEY",
		'grep -f .env README.md',
		'Select-String -Path .env -Pattern KEY',
		"grep -rn '.env' .env",
	]) {
		assert.equal(run('guard-edit.mjs', bash(cmd)).code, 2, cmd);
	}
	assert.equal(run('guard-edit.mjs', bash('grep -nE "app|server.ts" .claude/settings.json'), active).code, 0, 'quoted | in a pattern');
});

test('--repo limits each hook to this repo', () => {
	for (const [hook, cmd] of [
		['guard-edit.mjs', 'cat .env'],
		['guard-push.mjs', 'git push origin main'],
		['guard-merge.mjs', 'gh repo edit --enable-auto-merge'],
	]) {
		assert.equal(run(hook, { ...bash(cmd), cwd: tmp }, {}, ['--repo', repo]).code, 0, `${hook} outside the repo`);
		assert.equal(run(hook, bash(cmd), {}, ['--repo', repo]).code, 2, `${hook} inside the repo`);
	}
});

// Bypasses and false positives found by the adversarial review of PR #105.
test('review fixes: merge and admin bypasses are blocked', () => {
	const ok = fixture('review-ok');
	for (const cmd of [
		`gh pr edit 7 --base main; gh pr merge 7 --squash --match-head-commit ${SHA}`,
		`gh pr merge 7 --squash --match-head-commit ${SHA} && echo done`,
		"bash -c 'gh pr merge 7 --admin'",
		'cmd /c "gh pr merge 7 --admin --merge"',
		"Start-Process gh -ArgumentList 'pr merge 7 --admin'",
		"bash <<'EOF'\ngh pr merge 7 --admin\nEOF",
		'gh pr edit 7 --base main',
		'gh pr edit 7 -B master',
		'gh api graphql --input body.json',
		'gh api graphql -F query=@q.graphql',
		'gh api graphql -f query="$(cat m.gql)"',
		'gh api -iXDELETE repos/o/r/git/refs/heads/m4',
		"gh alias set mm 'pr merge'",
		'gh extension install someone/gh-x',
		'gh auth status --show-token',
		'git credential fill',
		"curl -X POST -H 'Authorization: token x' https://api.github.com/repos/o/r/pulls/7/merge",
		'Invoke-RestMethod -Method Put https://api.github.com/repos/o/r/pulls/7/merge',
	]) {
		assert.equal(run('guard-merge.mjs', bash(cmd), ok).code, 2, cmd);
	}
	for (const cmd of [
		'gh pr edit 7 --base run/m4b',
		'gh pr edit 7 --add-label fixed-in-m4b',
		'gh auth status',
		"gh pr create --base run/m4b --body-file - <<'EOF'\nMerged with gh pr merge 7 --squash --admin later\nEOF",
	]) {
		assert.equal(run('guard-merge.mjs', bash(cmd), ok).code, 0, cmd);
	}
	assert.equal(run('guard-push.mjs', bash("bash -c 'git push origin main'")).code, 2, 'nested push');
});

test('review fixes: more guardrail files, fewer false positives', () => {
	for (const p of ['.mcp.json', 'CLAUDE.local.md', '.gitleaksignore', '.gitleaks.toml', 'C:/Users/x/.claude.json']) {
		assert.equal(run('guard-edit.mjs', edit(p, 'Write'), active).code, 2, p);
	}
	for (const cmd of [
		'git commit -m "fix: load JWT_SECRET from .env in tests"',
		'gh pr create --title "x" --body "Reads TRUST_PROXY_HOPS from .env"',
		"gh issue comment 104 --body-file - <<'EOF'\nPlease add Read(./**/.env.staging) to the denies\nEOF",
		'type CLAUDE.md',
		"find .claude -name '*.mjs'",
		'sed -n 1,5p .github/workflows/ci.yml',
	]) {
		assert.equal(run('guard-edit.mjs', bash(cmd), active).code, 0, cmd);
	}
});

test('session-pointer: prints only while a run is active', () => {
	assert.equal(run('session-pointer.mjs', {}).stdout, '');
	const out = run('session-pointer.mjs', {}, active).stdout;
	assert.match(out, /Milestone run M4b in progress \(branch run\/m4b, epic #85, tracking issue #150\)/);
	assert.match(out, /milestone-run\/SKILL\.md/);
});

test('run.mjs: start, status and end round-trip in a scratch home', () => {
	const home = join(tmp, 'home');
	mkdirSync(join(home, '.claude'), { recursive: true });
	const settingsPath = join(home, '.claude', 'settings.json');
	const before = { autoMode: { environment: ['$defaults', 'M4 run (workout-optimizer): old note'] }, theme: 'dark' };
	writeFileSync(settingsPath, JSON.stringify(before));
	const marker = join(tmp, 'round-trip.json');
	const env = { ...process.env, HOME: home, USERPROFILE: home, GUARD_RUN_MARKER: marker };
	const cli = (...args) => spawnSync(process.execPath, [join(here, 'run.mjs'), ...args], { encoding: 'utf8', env });

	assert.equal(cli('start', '--milestone', 'M4b').status, 1, 'start needs --epic and --tracking');
	const started = cli('start', '--milestone', 'M4b', '--epic', '85', '--tracking', '150');
	assert.equal(started.status, 0, started.stderr);
	assert.deepEqual(
		{ ...JSON.parse(readFileSync(marker, 'utf8')), started: 'x' },
		{ milestone: 'M4b', branch: 'run/m4b', epic: 85, tracking: 150, started: 'x' },
	);
	assert.ok(existsSync(join(home, '.claude', 'workout-optimizer-run.json')), 'restore data outside the repo');
	const during = JSON.parse(readFileSync(settingsPath, 'utf8'));
	const commands = during.hooks.PreToolUse.flatMap((g) => g.hooks.map((h) => h.command));
	assert.equal(commands.length, 3);
	assert.ok(commands.every((c) => c.includes('/.claude/hooks/workout-optimizer/') && c.includes('--repo')));
	assert.equal(during.autoContinueAtUsageLimit, true);
	assert.equal(during.autoMode.environment.filter((e) => e.startsWith('Milestone run')).length, 2);
	assert.ok(!during.autoMode.environment.some((e) => e.startsWith('M4 run')), 'the old M4 notes are removed');
	assert.ok(existsSync(join(home, '.claude', 'hooks', 'workout-optimizer', 'guard-edit.mjs')));
	assert.ok(existsSync(`${settingsPath}.bak-run`));
	assert.equal(cli('start', '--milestone', 'M5', '--epic', '1', '--tracking', '2').status, 1, 'only one run at a time');
	assert.match(cli('status').stdout, /Active run: .*"run\/m4b".*\n.*present.*\n.*3 registered/s);

	assert.equal(cli('end').status, 0);
	assert.ok(!existsSync(marker));
	assert.ok(!existsSync(join(home, '.claude', 'hooks', 'workout-optimizer')));
	assert.deepEqual(JSON.parse(readFileSync(settingsPath, 'utf8')), { theme: 'dark' });
	assert.ok(!existsSync(join(home, '.claude', 'workout-optimizer-run.json')));
	assert.match(cli('status').stdout, /No milestone run is active/);

	// Review of #145: a lost marker loses nothing, and the user's own settings come back as they were.
	writeFileSync(settingsPath, JSON.stringify({ autoContinueAtUsageLimit: false, autoMode: { environment: ['my note'] } }));
	assert.equal(cli('start', '--milestone', 'M4b', '--epic', '85', '--tracking', '150').status, 0);
	rmSync(marker);
	assert.equal(cli('start', '--milestone', 'M4b', '--epic', '85', '--tracking', '150').status, 1, 'an unended run blocks start');
	assert.equal(cli('end').status, 0);
	assert.deepEqual(JSON.parse(readFileSync(settingsPath, 'utf8')), {
		autoContinueAtUsageLimit: false,
		autoMode: { environment: ['my note'] },
	});
});

// Bypasses found by the review of #145.
test('review of #145: .env stays blocked through search commands, escapes and substitutions', () => {
	for (const cmd of [
		'grep "$(cat .env >&2)" server',
		'grep "$(echo x > .env)" server',
		'grep "`cat .env`" server',
		'grep -ie. .env',
		'rg -ie. .env',
		'git grep --no-index -ie. .env',
		'grep --regex=. .env',
		'grep -f p.txt .env',
		'grep --file=p.txt .env',
		'Select-String -Li .env .',
		'cat -b .env',
		'cat -t .env',
	]) {
		assert.equal(run('guard-edit.mjs', bash(cmd)).code, 2, cmd);
	}
	for (const p of ['.env::$DATA', 'server/.env.', 'C:/x/.env:stream']) {
		assert.equal(run('guard-edit.mjs', edit(p, 'Write')).code, 2, p);
	}
	assert.equal(run('guard-edit.mjs', edit('C:/x/.env.example', 'Write')).code, 0, 'C: is a drive, .env.example is fine');
});

test('review of #145: run-only guards hold during a run', () => {
	for (const cmd of [
		"echo \\'; rm .claude/settings.json; echo \\'",
		'ls \\"; rm .claude/settings.json; ls \\"',
		'echo "$(x; rm .claude/settings.json)"',
		'rm .git/milestone-run*',
		'Remove-Item .git\\milestone-run*',
		'node .cl*/hooks/run.mjs end',
	]) {
		assert.equal(run('guard-edit.mjs', bash(cmd), active).code, 2, cmd);
	}
	// The user-level copy (--repo) treats a missing marker as an active run, and ignores GUARD_RUN_MARKER.
	const userCopy = (payload) => run('guard-edit.mjs', payload, {}, ['--repo', repo]).code;
	assert.equal(userCopy(edit(join(homedir(), '.claude', 'hooks', 'workout-optimizer', 'guard-merge.mjs'))), 2);
	assert.equal(userCopy(edit('.claude/settings.json')), 2);
	// A marker naming a non-run branch doesn't allow a self-merge there.
	const odd = join(tmp, 'odd-marker.json');
	writeFileSync(odd, JSON.stringify({ branch: 'feat/x' }));
	assert.equal(run('guard-merge.mjs', merge(), { ...fixture('odd', { base: 'feat/x' }), GUARD_RUN_MARKER: odd }).code, 2);
});

// Second review of #145. Cases it found that stay open are listed in the follow-up issue, not here.
test('second review of #145: heredoc tag lines, quotes, pattern flags, message flags', () => {
	const blocked = [
		['guard-edit.mjs', "cat <<'EOF' > .env\nX=1\nEOF"],
		['guard-edit.mjs', "cat <<'EOF' ; cat .env\nhi\nEOF"],
		['guard-push.mjs', "cat <<'EOF' ; git push --force origin main\nx\nEOF"],
		['guard-merge.mjs', "cat <<'EOF' ; gh pr merge 5 --admin --squash\nx\nEOF"],
		['guard-edit.mjs', 'git commit -m "it\'s $(cat .env)"'],
		['guard-edit.mjs', 'gh issue comment 1 -b "don\'t $(cat .env)"'],
		['guard-edit.mjs', 'echo \'a\' ; git commit -m "$(cat .env)"'],
		['guard-edit.mjs', 'grep .env -e KEY'],
		['guard-edit.mjs', 'rg .env -e KEY'],
		['guard-edit.mjs', 'grep .env --regexp=KEY'],
		['guard-edit.mjs', 'Select-String .env -Pattern KEY'],
		['guard-edit.mjs', 'git diff --no-index -b .env NUL'],
		['guard-edit.mjs', 'git -c core.editor=cat commit -t .env'],
		['guard-edit.mjs', 'git commit -F.env'],
		['guard-edit.mjs', 'gh issue comment 1 -F.env'],
		['guard-edit.mjs', 'grep -r {KEY,.env}'],
	];
	for (const [hook, cmd] of blocked) assert.equal(run(hook, bash(cmd)).code, 2, `${hook}: ${cmd}`);
	assert.equal(run('guard-edit.mjs', bash("cat <<'EOF' > CLAUDE.md\nx\nEOF"), active).code, 2, 'heredoc into CLAUDE.md during a run');
	for (const cmd of [
		'grep -rn --include=\'*.js\' "\.env" server',
		"grep -rn --exclude-dir=node_modules '.env' .",
		'rg -g \'*.md\' "\.env" docs',
		"rg -t js '.env' server",
		'git commit -m "docs: mention .env and CLAUDE.md"',
		'gh pr create --title "x" --body "it\'s about .env.local"',
		"gh pr create --body-file - <<'EOF'\nReads .env\nEOF",
	]) {
		assert.equal(run('guard-edit.mjs', bash(cmd)).code, 0, cmd);
	}
});
