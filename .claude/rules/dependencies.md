---
paths:
  - "**/package.json"
---

# Dependencies

- One lockfile, at the root, for every workspace. Never add a workspace lockfile, and never hand-merge
  `package-lock.json`: on a conflict, take either side and regenerate it with `npm install`.
- `npm install -w <workspace> <pkg>@<old version>` nests the package in the workspace's `node_modules` and breaks
  hoisting (M4: the hoisted `sass-loader` couldn't find `sass`). Bump to a version that hoists, or ask.
- Only packages the issue or the approved plan names, `@types/*` for packages in use, and a minimal bump that clears a
  confirmed blocker (noted in the PR description with its error). Anything else needs the user's approval.
