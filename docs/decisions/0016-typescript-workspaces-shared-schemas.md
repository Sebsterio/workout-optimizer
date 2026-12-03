# 0016. TypeScript, npm workspaces and shared Zod schemas

- Date: 2026-12-03
- Status: Accepted

## Context
[ADR 0008](0008-evolve-in-place-typescript.md) chose TypeScript, with validation schemas shared by client and server.
Facts checked on 2026-12-03:
- **TypeScript 7.0** (7.0.2, the native Go port) is stable, but it has no JavaScript API until 7.1.
  - typescript-eslint 8.74 supports only TypeScript below 6.1
    ([typescript-eslint#12518](https://github.com/typescript-eslint/typescript-eslint/issues/12518)).
  - TypeScript 6.0.3 is the newest version it supports.
- **Node 26 strips TypeScript types natively.** This has been stable since Node 25.2 and is on by default
  ([Node docs](https://nodejs.org/api/typescript.html)).
  - It rejects syntax that needs transforming: enums, namespaces with runtime code, and parameter properties.
  - It refuses `.ts` files under `node_modules`.
- **Validation libraries:**
  - Zod 4.6 implements Standard Schema and outputs JSON Schema.
  - Valibot 1.5 is smaller, and ArkType 3 is newer. Both have smaller communities.
  - ts-rest's last release, 3.52.1 in March 2025, supports only Zod 3.
- **Linting:** ESLint 10.16 is current, and ESLint 9 reached end of life on 2026-08-06. typescript-eslint supports
  ESLint 8.57–10. Biome 2.6 is an alternative to ESLint plus Prettier.
- **Spike B** (throwaway worktree, 2026-12-03, #73): a `shared` workspace exported a Zod schema as `.ts` source.
  - Plain `node` (Node 26.14, no flags) imported it through the npm workspace symlink on Windows: Node resolved the
    real path and stripped the types.
  - A CommonJS file loaded it with `require()`.
  - `tsc --noEmit` passed on TypeScript 6.0.3.
  - Vite bundled the same package.

Layouts considered:
- `client/`, `server/` and `shared/` as workspaces;
- `apps/` and `packages/`, which is more conventional but moves every path;
- keeping the root as the server package, which mixes the server's dependencies with the root's tooling.

## Decision
- **Layout:** npm workspaces `client`, `server` and `shared`, with one lockfile at the root.
  - The root `package.json` only orchestrates: scripts and shared dev tooling.
  - `server.js` and the server's dependencies move into `server/`.
- **TypeScript 6.0 in strict mode** in every workspace, with `erasableSyntaxOnly` and `verbatimModuleSyntax`. Move to
  TypeScript 7 once typescript-eslint supports it (expected with 7.1).
- **ESM everywhere** (`"type": "module"`).
- **The server runs its TypeScript directly** on Node 26, with no build step. `tsc --noEmit` type-checks every
  workspace in CI.
- **Shared schemas:** `shared/` exports Zod 4 schemas and their inferred types as TypeScript source. The client (via
  Vite) and the server (via Node) import it without a build step.
- **Lint and format:** ESLint 10 (flat config) with typescript-eslint, Prettier 3, and stylelint for the client's
  styles. The lint script's exit code must reflect every linter.

## Consequences
- Code uses union types and `as const` objects instead of enums, and no parameter properties.
- Install becomes one `npm ci` at the root. CLAUDE.md's commands change when M4 lands this.
- The Dockerfile (M5) installs the workspaces and runs the server's `.ts` entry with `node`.
- The TypeScript 7 upgrade is a later, separate step. Track typescript-eslint's support for 7.1.
- The API contract (how routes and the client share request and response types) is decided in the server framework
  ADR, building on these schemas.
