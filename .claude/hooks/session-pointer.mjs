#!/usr/bin/env node
// SessionStart hook (matchers compact|resume): during a milestone run (ADR 0030), point Claude back at the runbook after
// compaction or a resume. Prints nothing unless the run marker exists; stdout is added to the context.
import { activeRun } from "./lib.mjs";

const run = activeRun(process.cwd());
if (run) {
	const name = run.milestone || "(unknown milestone)";
	console.log(
		[
			`Milestone run ${name} in progress (branch ${run.branch || "?"}, epic #${run.epic || "?"}, tracking issue #${run.tracking || "?"}). Before anything else:`,
			"1. Read .claude/skills/milestone-run/SKILL.md and follow its \"Start or resume\" section.",
			`2. Run \`gh issue view ${run.epic || "<epic>"}\` for the step checklist, and read docs/STATUS.md on ${run.branch || "the run branch"}.`,
			"3. Check for subagents that a usage limit or compaction interrupted, and resume them with SendMessage.",
		].join("\n"),
	);
}
