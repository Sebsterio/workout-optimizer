#!/usr/bin/env node
// Installs (or with --uninstall removes) the user-level copies of the guard hooks for the M4 run (ADR 0028).
//
// The copies live in ~/.claude/hooks/workout-optimizer/, outside the repo, and are registered in ~/.claude/settings.json
// with `--repo <this repo>`, so they guard only this repo and its worktrees, and an edit inside the repo can't switch
// them off. It also sets `autoContinueAtUsageLimit: true` and adds two `autoMode.environment` notes for this repo.
// The first run writes a backup of the settings file.
// Run from the repo: `node .claude/hooks/install-user-guards.mjs` (or `--uninstall` when M4 closes).
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
// The main checkout, even when this runs from a worktree: the parent of git's common directory.
const common = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: here, encoding: "utf8" });
const repo = dirname(common.trim().replace(/\\/g, "/").replace(/\/$/, ""));
const home = homedir().replace(/\\/g, "/");
const target = `${home}/.claude/hooks/workout-optimizer`;
const settingsPath = `${home}/.claude/settings.json`;
const FILES = ["lib.mjs", "guard-push.mjs", "guard-merge.mjs", "guard-edit.mjs"];
const MARK = "/.claude/hooks/workout-optimizer/";
const uninstall = process.argv.includes("--uninstall");
// Auto mode reads `autoMode` only from user settings, as prose rules for its classifier (docs: auto-mode-config).
const ENVIRONMENT = [
	"M4 run (workout-optimizer): the GitHub repo Sebsterio/workout-optimizer is the user's own; pushing feature branches, opening PRs, and commenting on or editing its issues are routine. Merges are checked by a PreToolUse hook (guard-merge.mjs).",
	"M4 run (workout-optimizer): installing npm packages from the public npm registry into this repo, and running its npm scripts, Vitest, Playwright and node scripts/*.mjs, are routine.",
];

const settings = existsSync(settingsPath) ? JSON.parse(readFileSync(settingsPath, "utf8")) : {};
// The first run keeps a backup of the settings as they were before M4.
if (!existsSync(`${settingsPath}.bak-m4`)) writeFileSync(`${settingsPath}.bak-m4`, JSON.stringify(settings, null, 2) + "\n");

// Drop any earlier registration of these hooks, then add the current one.
const pre = (settings.hooks?.PreToolUse || [])
	.map((g) => ({ ...g, hooks: (g.hooks || []).filter((h) => !String(h.command || "").includes(MARK)) }))
	.filter((g) => g.hooks.length);

if (uninstall) {
	rmSync(target, { recursive: true, force: true });
} else {
	mkdirSync(target, { recursive: true });
	for (const f of FILES) copyFileSync(join(here, f), `${target}/${f}`);
	const cmd = (f) => ({ type: "command", command: `node "${target}/${f}" --repo "${repo}"` });
	pre.push(
		{ matcher: "Bash|PowerShell", hooks: [cmd("guard-push.mjs"), cmd("guard-merge.mjs")] },
		{ matcher: "Bash|PowerShell|Edit|Write|MultiEdit|NotebookEdit|Read", hooks: [cmd("guard-edit.mjs")] },
	);
	settings.autoContinueAtUsageLimit = true;
}

// Replace our autoMode.environment entries, keeping everyone else's and the built-in defaults.
const env = (settings.autoMode?.environment || ["$defaults"]).filter((e) => !String(e).startsWith("M4 run (workout-optimizer)"));
if (!env.includes("$defaults")) env.unshift("$defaults");
settings.autoMode = { ...(settings.autoMode || {}), environment: uninstall ? env : [...env, ...ENVIRONMENT] };

settings.hooks = { ...(settings.hooks || {}), PreToolUse: pre };
if (!pre.length) delete settings.hooks.PreToolUse;
if (settings.hooks && !Object.keys(settings.hooks).length) delete settings.hooks;
writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + "\n");
console.log(`${uninstall ? "Removed" : "Installed"} the M4 guard hooks (${target}) in ${settingsPath}; backup at ${settingsPath}.bak-m4.`);
