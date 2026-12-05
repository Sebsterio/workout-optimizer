# API tests (Vitest, `api` project)

- They run against an in-memory MongoDB replica set whose version is pinned in the root `package.json`
  (`config.mongodbMemoryServer.version`). The first run downloads it to `~/.cache/mongodb-binaries` (about 800 MB on
  Windows). When changing the pin, check the download exists: some patch versions return 403 on `fastdl.mongodb.org`.
- Build a `Cookie` header only with `cookieHeader()` from `cookies.js`, never by joining `Set-Cookie` values: a
  retried sign-up sets the session cookie twice (#126), and `cookieHeader()` keeps them the way a browser does.
