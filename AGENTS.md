# Agent Guidelines — Grepo

Rules every AI coding agent must follow when making changes in this repository.

## Code Patterns

Read [docs/en/contributing/code-patterns.md](./docs/en/contributing/code-patterns.md) before changing code, and [docs/en/contributing/architecture.md](./docs/en/contributing/architecture.md) for the process boundaries.

## Rust and Tauri

Read [backend/AGENT.md](./backend/AGENT.md) before changing anything in `backend/`: it holds the Rust, rustdoc and Tauri rules.

## Build and Test

Read [docs/en/contributing/local-usage.md](./docs/en/contributing/local-usage.md) before building or testing. Use the Task commands (`task install`, `task tests`, `task lint`, `task typecheck`, `task run-dev`): the same on Linux, Windows and macOS. The repository's root holds no tool of a stack: `frontend/` (Node, pnpm), `backend/` (Rust, Cargo) and `docs/` (Node, pnpm) each own theirs, so never add a `package.json`, a lint or a build configuration at the root.

## Commit Messages

Read [docs/en/contributing/dev-workflow.md](./docs/en/contributing/dev-workflow.md) before committing: it holds the Conventional Commits convention release-please reads, the CI, the release process and the documentation site. Never edit the version or `CHANGELOG.md` by hand.

The CI rejects a pull request with one message that breaks the rules of `@commitlint/config-conventional` (`.github/commitlint.config.cjs`). So:

- **Before writing a commit message**, check it against these rules: a header `type(scope): subject` of at most 100 characters, a `type` among `build`, `chore`, `ci`, `docs`, `feat`, `fix`, `perf`, `refactor`, `revert`, `style`, `test`, a subject that is not empty, not capitalized and without a final period, a blank line before the body and before the footer, and no body or footer line over 100 characters. Keep the header short (about 72 characters): the details go in the body.
- **Before every push**, run `task lint-commits` (it checks the commits after `origin/main`, with the CI's rules) and fix any message it reports, by rewording the commit (a rebase, which keeps the signing rule below), before pushing. The same check runs again when the pull request is edited.

Sign every commit (GPG or SSH signature): keep `commit.gpgsign` enabled (`git config commit.gpgsign true`), and never bypass it with `--no-gpg-sign` or `-c commit.gpgsign=false`. This includes commits made by rebase, amend or squash. If signing fails (no key, no passphrase prompt available), stop and tell the user instead of committing unsigned.

## Per-Change Checklist

Before considering any change complete:

1. The change is covered by tests.
2. `task tests`, `task lint`, `task typecheck` and `task build-system-unpacked` all pass, and `task build-docs` when the documentation changed (it fails on a dead link).
3. The documentation in `docs/en/` is updated to reflect the change.
4. A new or changed user-facing feature is reflected in the pages of [docs/en/guide/features/](./docs/en/guide/features/) and the [README](./README.md).
5. A change to the code architecture, the IPC contract or the saved files updates [docs/en/contributing/architecture.md](./docs/en/contributing/architecture.md).
6. A change to the theme variables updates [docs/en/contributing/theme.md](./docs/en/contributing/theme.md).
7. A change to a feature's UI or UX regenerates its screenshots in `docs/en/guide/images/` (mock data, never real repositories or tokens), and the pages showing them stay accurate.
8. A new page adds its preview for the themes: a mock page in `frontend/src/renderer/src/components/settings/preview/`, listed in `preview-pages.ts`, with its button's test updated.
9. A style change updates, where needed, the theme previews of that folder (so they still look like the pages) and the custom theme variables (`frontend/src/shared/themes/theme-tokens.ts`, the included themes and `palette-theme.ts`): components read colors from variables only, and no variable is left unused or shown by no preview.
10. Adding, removing or upgrading to a new major version a tool the project uses (a framework, a library, a linter, a formatter, a runner or a toolchain) updates its badge in the [README](./README.md), in the group of its purpose (Backend, Frontend, Docs, Tooling), with the version shown (Tauri, Rust, Vue.js, TypeScript, Vite, Vitest, pnpm, ESLint, Prettier, VitePress, markdownlint, mise, Task), and the pins of `mise.toml` stay in step with it.
