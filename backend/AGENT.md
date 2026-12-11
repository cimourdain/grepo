# Agent Guidelines — Rust app (`backend`)

Rules for every AI coding agent changing the Tauri/Rust side. They add to the repository's [AGENTS.md](../AGENTS.md) (checklist, commits, docs) and to [code-patterns](../docs/en/contributing/code-patterns.md); [architecture](../docs/en/contributing/architecture.md) lists the modules.

Apply Rust and Tauri best practices by default. When a rule below doesn't cover a case, follow the [Rust API Guidelines](https://rust-lang.github.io/api-guidelines/), the [Rust style guide](https://doc.rust-lang.org/style-guide/), and [Tauri 2's documentation](https://v2.tauri.app/).

## Build and check

Use the repository's Task commands (`task tests`, `task lint`, `task typecheck`, `task build-system-unpacked`; `task backend:test`, `task backend:lint` and `task backend:typecheck` run the Rust side alone), which run these:

- `cargo fmt` (`rustfmt.toml`: 100 columns) and `cargo clippy --all-targets -- -D warnings`: no warning, and no `#[allow(...)]` without a comment saying why.
- `cargo test`, and `RUSTDOCFLAGS="-D warnings" cargo doc --no-deps --document-private-items`: the documentation builds without a warning (a broken intra-doc link fails it).
- `frontend/scripts/ipc-contract.test.ts` checks that the commands in `lib.rs` are those of `frontend/src/shared/ipc-contract.ts`.

## Rust

- Edition 2021, stable toolchain. Prefer the standard library, then a well-maintained crate; every new dependency is justified in the commit and uses the fewest features it needs.
- Errors: return `Result`, never `unwrap()`/`expect()`/`panic!`/indexing that can panic outside tests (an `expect` is allowed on a startup invariant, with the reason as its message). Use a typed error or a `String` the page shows as is; add context where the error is produced. Don't swallow an error: handle it, return it, or log why it is safe to ignore.
- Ownership: borrow (`&str`, `&Path`, `&[T]`) in parameters, return owned values; no needless `clone()`. Prefer iterators over index loops, `?` over nested `match`, and `Option`/`Result` combinators over sentinel values.
- Types: make invalid states unrepresentable (enums over strings and flags, newtypes where two values of one type can be mixed up). Derive `Debug` on every type, and `Clone`, `PartialEq`, `Default`, `Serialize`, `Deserialize` only where used. Name by the API guidelines: `as_`/`to_`/`into_` conversions, `is_`/`has_` predicates, no `get_` prefix on plain getters.
- Visibility: everything is private unless another module uses it (`pub(crate)` before `pub`). The crate has no public API.
- No `unsafe`. Blocking work (files, processes, network) never runs on the async runtime's threads: use `tokio` APIs or `spawn_blocking`.
- Never hold a lock across an `.await`. Keep critical sections short.
- Injected dependencies (a trait, a base URL, a folder) keep modules testable without the system, the network or the keyring.

## Structure

- One module per concern, in `src/`, declared in `lib.rs`. `main.rs` only calls `grepo_lib::run()`. A module stays focused: when it holds several concerns, split it.
- A module's order: `//!` doc, imports (`std`, external crates, then `crate`), constants, types, `impl`s, functions, then `#[cfg(test)] mod tests`.
- Pure logic (parsing, rules, formatting) is separate from I/O so it is unit-tested directly.
- Tests live beside the code (`#[cfg(test)] mod tests`), named for the behavior (`rejects_a_relative_path`), use `tempfile` for files and `test_support.rs`'s local server for HTTP; no test touches the real configuration folder, the network or the keyring. A change is not done without tests.

## Documentation (rustdoc)

Follow [The rustdoc book](https://doc.rust-lang.org/rustdoc/) and the [documentation conventions of the API guidelines](https://rust-lang.github.io/api-guidelines/documentation.html).

- Every module starts with a `//!` comment: what it is for, in one summary line, then the details. Every item has a `///` comment, private ones and struct fields and enum variants included: the TypeScript side does the same. Code written or changed from now on is fully documented; much of the first Rust port still lacks comments on fields, methods and constants (`cargo clippy -- -W clippy::missing_docs_in_private_items` lists them): document an item whenever you touch it.
- The first line is a short summary sentence in the third person, ending with a period ("Reads the settings file."); a blank line, then the details. Say what and why, not how the code reads.
- Use the standard sections where they apply, with these exact headings: `# Errors` (when a function returns `Result`: each case that fails), `# Panics` (when it can panic), `# Safety` (for `unsafe`, which is not used), `# Examples`.
- Examples are doc tests that compile and run (` ```rust `), or ` ```ignore `/` ```text ` with a reason when they can't (the crate is private, so a doc test can't reach private items: prefer a unit test and a prose example then). Hide boilerplate lines by starting them with `#`. Use `?` rather than `unwrap()` in examples.
- Link with intra-doc links (`[`Type`]`, `[`module::function`]`, `[`Self::method`]`), not bare names or URLs to the source. Put code, types and paths in backticks.
- Document the behavior a caller relies on: units, ranges, what is read or written, what is cached, what happens on failure.
- Comments inside functions (`//`) explain a non-obvious _why_; don't narrate the code. No commented-out code. Keep `TODO`s out: open an issue.
- A change to a public contract (a command's arguments or result, a saved file) updates the doc comment, `frontend/src/shared/ipc-contract.ts` and `docs/en/contributing/architecture.md` together.

## Tauri

- **Commands** are the only door of the page. Each method of `window.api` is one `#[tauri::command]` in `commands.rs`, named as its `IpcChannel` value (snake_case) and registered in `lib.rs`'s `generate_handler!`. Keep a command thin: validate the input, call a module, shape the answer. The page's arguments are untrusted: parse them leniently into types and reject what isn't valid; never build a path, a command line or a URL from them unchecked.
- Commands take the state through `tauri::State<'_, AppState>` and the `AppHandle`/`Window` only when they need it. Prefer `async` commands for anything that waits (network, processes), `#[tauri::command]` sync ones for quick work. Shared state is managed with `.manage()`, behind `Arc`/`Mutex`/`RwLock` (the lightest one that fits).
- **Events** go from the app to the page with `emit` and keep the names of `ipc-contract.ts`. A payload is a `Serialize` type with `#[serde(rename_all = "camelCase")]`, as the TypeScript types are.
- **Security** is least privilege. `capabilities/default.json` holds only the permissions the page needs (`core:default`); add a plugin permission only for a feature that needs it, scoped as narrowly as possible. Keep the page's CSP in `tauri.conf.json` strict (its own files, `data:` images, Tauri's IPC) and the navigation guard (`desktop::is_app_url`) in place. External links open only through `open_external`, which checks the URL. The GitHub token never reaches the page and is never logged.
- **Plugins** (`dialog`, `opener`, `notification`) are initialized in `run()` and used from Rust; the page does not call them directly.
- **Windows and resources**: create windows and the tray in `desktop.rs`, from the app's configuration; read bundled files through `include_str!`/`include_bytes!` or Tauri's resource API, not by relative paths at run time. Paths of user data come from `config.rs` (`dirs`), never hard-coded.
- **Platforms**: guard platform code with `cfg(target_os = "...")` and keep a working fallback (or a clear "unsupported" result) on the others; the app runs on Linux, Windows and macOS.
- **Configuration**: `tauri.conf.json` is the single source for the identifier, version (`package.json`'s, never edited by hand) and bundle settings; a local build only overrides what `tauri.local.conf.json` holds. Keep `Cargo.toml`'s Tauri crates and the `@tauri-apps/*` packages on the same major (and compatible minor) version.
- **Logging and failures**: a failed command returns an error the page shows; never leave a failure silent, and never print a secret.
