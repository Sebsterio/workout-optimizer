# Subagents in a milestone run

Read this when you delegate. Always set the model through the agent type, and say which and why in one line.

| Work                                   | Agent       | Model, effort                                                                                   |
| -------------------------------------- | ----------- | ----------------------------------------------------------------------------------------------- |
| Mechanical upgrades, renames, codemods | migrator    | Sonnet, medium                                                                                  |
| Tests (characterization or test-first) | test-writer | Sonnet; effort `high` for sync and data code                                                    |
| PR review                              | reviewer    | Opus, high; `xhigh` for auth, sync, data isolation, security, and the final whole-branch review |
| Lookups, inventories                   | scout       | Haiku, low                                                                                      |
| Surveys of unfamiliar code             | explorer    | Sonnet, low                                                                                     |

## Prompt patterns that worked in M4

- **Test-first:** the test-writer writes the failing test and shows it fails; then the migrator (or you) makes it pass.
- **Tricky tests:** have the test-writer validate them against a throwaway reference implementation, then delete it.
  A test that passes against the real code alone may pass for the wrong reason.
- **One editor at a time:** only one agent edits the working tree at a time, and that includes you.
- **Summaries, not contents:** ask for findings with `path:line`, capped in length; never whole files.
- **Reviewer checks beyond the diff:** changes that could weaken CI without touching a guardrail file, and every test
  removed or loosened. After you fix a high-severity finding, run the reviewer again on the fix: in M4, second rounds
  found real bugs.
- **Usage limits:** a limit can stop a background agent mid-task. Resume it with SendMessage; its work is kept. Post
  the fix plan on the PR before long work, so a fresh session can continue from it.
