# 0007. Agent capacity: Claude Max 5x

- Date: 2026-12-02
- Status: Accepted

## Context
The user wants to learn long-running agent work: goals, loops, branches, worktrees, cloud sessions, `/batch` and
orchestrating several agents. The Claude plan's usage limits cap how much can run in parallel.

## Decision
Plan for the Max 5x plan:
- Run at most 2–3 parallel tracks.
- Model per subagent:
  - Sonnet by default;
  - Haiku for listings;
  - Opus only for judgment calls.
- Introduce one automation technique at a time, each where it fits (see the execution modes in
  [ROADMAP.md](../ROADMAP.md#execution-modes)).

## Consequences
- Heavy fan-out, such as `/batch` or many agents, is reserved for mechanical migrations once tests exist (M4).
- Each new technique comes with a note on why it fits, its token cost and what to watch.
