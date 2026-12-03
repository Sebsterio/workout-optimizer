#!/usr/bin/env node
// SessionStart hook (matchers compact|resume): after compaction or a resume during the M4 run, point Claude back at the
// runbook. Prints only on the m4 branch or an M4 step branch (`<prefix>/m4-<n>-...`); stdout is added to the context.
import { execFileSync } from "node:child_process";

let branch = "";
try {
	branch = execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { encoding: "utf8" }).trim();
} catch {
	process.exit(0);
}
if (branch === "m4" || /^[a-z]+\/m4-\d+/.test(branch)) {
	console.log(
		[
			`M4 run in progress (branch ${branch}). Before anything else:`,
			"1. Invoke the m4-run skill again and follow it.",
			"2. Run `gh issue view 28` for the step checklist, and read docs/STATUS.md on this branch.",
			"3. Check for subagents that a usage limit or compaction interrupted, and resume them with SendMessage.",
		].join("\n"),
	);
}
