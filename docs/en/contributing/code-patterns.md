# Code patterns

- TypeScript strict, ESLint (flat config) and Prettier (`singleQuote`, no semicolons, 100 columns): run `task lint`.
- Every module starts with a doc comment saying what it does, with an `@example` where useful; every function has a JSDoc with `@param`s. ESLint requires explicit return types.
- Vue 3 `<script setup lang="ts">`, scoped styles reading theme variables only. A component's top comment says what it shows and how it behaves.
- The Rust side follows [backend/AGENT.md](https://github.com/cimourdain/grepo/blob/main/backend/AGENT.md).
- Logic lives in small pure modules (`frontend/src/shared`, the modules of `backend/src`) with injected system dependencies (a trait, a base URL), so it is unit-tested without a window; components stay thin. Rust follows `cargo fmt` (`backend/rustfmt.toml`) and clippy without warnings, each module has its doc comment and its tests beside it.
- The renderer reaches the app only through `window.api` and `frontend/src/shared/ipc-contract.ts` (one `#[tauri::command]` per method, registered in `lib.rs`). Validate every argument in the command: it is untrusted.
- Never leave a failure silent: a failed call shows a readable message in the page.
