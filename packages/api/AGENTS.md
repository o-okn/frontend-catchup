# AGENTS.md

A [Hono](https://hono.dev) app running on Node.js. `src/app.ts` exports `createApp({ db, chaos })`; `src/index.ts` serves it with `@hono/node-server` on port 8787 (`PORT`).

## Run

This package lives in a pnpm workspace. Run commands from the repository root or with `pnpm --filter api <script>`.

- `pnpm --filter api db:migrate` / `db:seed` prepare `local.db`.
- `pnpm --filter api dev` starts the server with tsx in watch mode. It is for humans; do not start it to check your work. Use the tests (`app.request()`) instead.
- `pnpm --filter api typecheck` / `test` / `build`. `build` emits `dist/`, whose `client.d.ts` is what the apps import as `api/client`.

## Docs

Fetch https://hono.dev/llms.txt to find the page, then fetch it with the `Accept: text/markdown` header, for example `curl -H "Accept: text/markdown" https://hono.dev/docs/guides/best-practices`.
