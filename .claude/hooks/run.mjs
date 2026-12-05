#!/usr/bin/env node
// Starts, shows or ends a milestone run (ADR 0030; the checklist is docs/milestone-runs.md). Run it from the repo:
//   node .claude/hooks/run.mjs start --milestone M4b --epic 85 --tracking 150 [--branch run/m4b]
//   node .claude/hooks/run.mjs status
//   node .claude/hooks/run.mjs end
//
// `start` writes the run marker (<git-common-dir>/milestone-run.json, lib.mjs), copies the guard hooks to
// ~/.claude/hooks/workout-optimizer/ and registers them in ~/.claude/settings.json with `--repo <this repo>`, so an edit
// inside the repo can't switch them off and other projects are unaffected. It also sets `autoContinueAtUsageLimit` and
// adds two `autoMode.environment` notes for this repo, after saving the settings to settings.json.bak-run and what `end`
// restores to ~/.claude/workout-optimizer-run.json. It refuses while a run, or an unended one, is on record.
// `end` removes the marker, the copies, the registration and the notes, and restores `autoContinueAtUsageLimit`.
// GUARD_RUN_MARKER overrides the marker path (tests); HOME or USERPROFILE decide the user folder.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { activeRun, markerPath } from "./lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
// The main checkout, even when this runs from a worktree: the parent of git's common directory.
const common = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: here, encoding: "utf8" });
const repo = dirname(common.trim().replace(/\\/g, "/").replace(/\/$/, ""));
const marker = markerPath(here);
const home = homedir().replace(/\\/g, "/");
const target = `${home}/.claude/hooks/workout-optimizer`;
const settingsPath = `${home}/.claude/settings.json`;
// What `end` restores, kept outside the repo so a lost marker can't lose it. Its presence also means a run wasn't ended.
const restorePath = `${home}/.claude/workout-optimizer-run.json`;
const FILES = ["lib.mjs", "guard-push.mjs", "guard-merge.mjs", "guard-edit.mjs"];
const MARK = "/.claude/hooks/workout-optimizer/";
// Auto mode reads `autoMode` only from user settings, as prose rules for its classifier. The M4 prefix is the notes
// install-user-guards.mjs wrote before ADR 0030; they are removed too.
const NOTE = "Milestone run (workout-optimizer)";
const OLD_NOTES = [NOTE, "M4 run (workout-optimizer)"];
const ENVIRONMENT = [
	`${NOTE}: the GitHub repo Sebsterio/workout-optimizer is the user's own; pushing feature branches, opening PRs, and commenting on or editing its issues are routine. Merges are checked by a PreToolUse hook (guard-merge.mjs).`,
	`${NOTE}: installing npm packages from the public npm registry into this repo, and running its npm scripts, Vitest, Playwright and node scripts/*.mjs, are routine.`,
];

const fail = (msg) => {
	console.error(`run.mjs: ${msg}`);
	process.exit(1);
};
const loadSettings = () => (existsSync(settingsPath) ? JSON.parse(readFileSync(settingsPath, "utf8")) : {});

// Removes this repo's hook registrations and notes from the settings object; returns it.
function unregister(settings) {
	const pre = (settings.hooks?.PreToolUse || [])
		.map((g) => ({ ...g, hooks: (g.hooks || []).filter((h) => !String(h.command || "").includes(MARK)) }))
		.filter((g) => g.hooks.length);
	settings.hooks = { ...(settings.hooks || {}), PreToolUse: pre };
	if (!pre.length) delete settings.hooks.PreToolUse;
	if (!Object.keys(settings.hooks).length) delete settings.hooks;
	if (settings.autoMode?.environment) {
		const env = settings.autoMode.environment.filter((e) => !OLD_NOTES.some((p) => String(e).startsWith(p)));
		settings.autoMode = { ...settings.autoMode, environment: env };
		// Only the built-in defaults left: the same as no setting.
		if (env.length === 1 && env[0] === "$defaults") delete settings.autoMode.environment;
		if (!Object.keys(settings.autoMode).length) delete settings.autoMode;
	}
	return settings;
}

function arg(name) {
	const i = process.argv.indexOf(`--${name}`);
	return i >= 0 ? process.argv[i + 1] : undefined;
}

function start() {
	const current = activeRun(here);
	if (current) fail(`a run is already active (${JSON.stringify(current)}, marker ${marker}); run \`end\` first.`);
	if (existsSync(restorePath)) fail(`the last run wasn't ended (${restorePath} exists); run \`end\` first.`);
	const milestone = arg("milestone");
	const epic = Number(arg("epic"));
	const tracking = Number(arg("tracking"));
	if (!/^[A-Za-z0-9][\w.-]*$/.test(milestone || "")) fail("--milestone <name> is required, e.g. --milestone M4b.");
	if (!Number.isInteger(epic) || epic <= 0) fail("--epic <issue number> is required.");
	if (!Number.isInteger(tracking) || tracking <= 0) fail("--tracking <issue number> is required.");
	const branch = arg("branch") || `run/${milestone.toLowerCase()}`;
	if (!/^run\/[\w.-]+$/.test(branch)) fail(`--branch must be run/<name> (got ${branch}).`);

	const settings = loadSettings();
	mkdirSync(dirname(settingsPath), { recursive: true });
	writeFileSync(`${settingsPath}.bak-run`, JSON.stringify(settings, null, 2) + "\n");
	const restore = { autoContinueAtUsageLimit: "autoContinueAtUsageLimit" in settings ? settings.autoContinueAtUsageLimit : null };

	unregister(settings);
	const env = settings.autoMode?.environment || [];
	restore.addedDefaults = !env.includes("$defaults");
	if (restore.addedDefaults) env.unshift("$defaults");
	writeFileSync(restorePath, JSON.stringify(restore, null, 2) + "\n");
	mkdirSync(target, { recursive: true });
	for (const f of FILES) copyFileSync(join(here, f), `${target}/${f}`);
	const cmd = (f) => ({ type: "command", command: `node "${target}/${f}" --repo "${repo}"` });
	settings.hooks = { ...(settings.hooks || {}) };
	settings.hooks.PreToolUse = [
		...(settings.hooks.PreToolUse || []),
		{ matcher: "Bash|PowerShell", hooks: [cmd("guard-push.mjs"), cmd("guard-merge.mjs")] },
		{ matcher: "Bash|PowerShell|Edit|Write|MultiEdit|NotebookEdit", hooks: [cmd("guard-edit.mjs")] },
	];
	settings.autoContinueAtUsageLimit = true;
	settings.autoMode = { ...(settings.autoMode || {}), environment: [...env, ...ENVIRONMENT] };
	writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + "\n");

	const run = { milestone, branch, epic, tracking, started: new Date().toISOString() };
	writeFileSync(marker, JSON.stringify(run, null, 2) + "\n");
	console.log(`Started ${milestone} on ${branch} (epic #${epic}, tracking #${tracking}).`);
	console.log(`Marker: ${marker}\nUser-level guards: ${target}, registered in ${settingsPath} (backup: ${settingsPath}.bak-run).`);
}

function end() {
	const run = activeRun(here);
	const restore = existsSync(restorePath) ? JSON.parse(readFileSync(restorePath, "utf8")) : {};
	const settings = unregister(loadSettings());
	const prev = restore.autoContinueAtUsageLimit;
	if (prev === null) delete settings.autoContinueAtUsageLimit;
	else if (prev !== undefined) settings.autoContinueAtUsageLimit = prev;
	if (restore.addedDefaults && settings.autoMode?.environment) {
		settings.autoMode.environment = settings.autoMode.environment.filter((e) => e !== "$defaults");
		if (!settings.autoMode.environment.length) delete settings.autoMode.environment;
		if (!Object.keys(settings.autoMode).length) delete settings.autoMode;
	}
	if (existsSync(settingsPath)) writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + "\n");
	rmSync(target, { recursive: true, force: true });
	rmSync(marker, { force: true });
	rmSync(restorePath, { force: true });
	console.log(`${run ? `Ended ${run.milestone || "the run"}` : "No run was active"}: marker, user-level guards and notes removed (${settingsPath}).`);
}

function status() {
	const run = activeRun(here);
	const settings = loadSettings();
	const hooks = (settings.hooks?.PreToolUse || []).flatMap((g) => g.hooks || []).filter((h) => String(h.command || "").includes(MARK));
	console.log(run ? `Active run: ${JSON.stringify(run)}` : "No milestone run is active.");
	console.log(`Marker: ${marker} (${existsSync(marker) ? "present" : "absent"})`);
	console.log(`User-level guards: ${hooks.length} registered in ${settingsPath}; copies ${existsSync(target) ? "present" : "absent"} in ${target}.`);
}

const command = process.argv[2];
if (command === "start") start();
else if (command === "end") end();
else if (command === "status") status();
else fail("usage: node .claude/hooks/run.mjs start --milestone <M> --epic <n> --tracking <n> [--branch run/<m>] | status | end");
