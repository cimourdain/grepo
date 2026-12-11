# Grepo backend

The Rust half of [Grepo](../README.md): a [Tauri 2](https://v2.tauri.app/) app that owns the window, the tray icon, the notifications and everything that touches the system. The page (`frontend/src/renderer`, Vue 3) runs in the app's webview and has no system access of its own: it calls the commands of this crate.

## Purpose

- Find the local git repositories of a workspace and read their remote and branch, without running `git`.
- Store the user's configuration as JSON files (settings, naming rules, views, presets, custom themes) and export or import it.
- Talk to git services (GitHub, GitLab, Gitea profiles; orgs, repositories and pull requests for GitHub so far) with personal access tokens kept in the system keyring: organizations, teams, repositories, CODEOWNERS and the pull requests, refreshed in the background with a notification on new ones.
- Run the Repos page actions (git provider, CircleCI, VS Code, the custom tools, all) on repositories, and `git clone` over SSH.
- Check GitHub for a newer release of Grepo, and install it (Tauri's updater plugin, signed packages).
- Apply the page's regular expressions with JavaScript's semantics, so the Rust and the page agree.

## Structure

```text
backend/
  Cargo.toml              crate `grepo` (library `grepo_lib`, binary `grepo`)
  rust-toolchain.toml     the toolchain rustup installs here (stable, rustfmt, clippy)
  Taskfile.yml            the tasks of this folder (`task backend:<name>`)
  build.rs                tauri-build, rebuilt when `GREPO_BUILD` changes
  tauri.conf.json         window, security policy (CSP), bundle targets, build commands
  tauri.local.conf.json   overrides of a local build (name, identifier, icons)
  capabilities/           the permissions the page gets (`core:default` only)
  data/themes.json        what custom themes are validated against, generated from frontend/src/shared
  icons/, icons-local/    the app's icons for a release and for a local build
  src/                    the code, one module per concern
```

The modules of `src/`:

| Module                                              | Role                                                                                                         |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `main.rs`, `lib.rs`                                 | Entry point; `run()` builds the state, registers the commands, creates the tray and the window.              |
| `commands.rs`                                       | One `#[tauri::command]` per method of `window.api`: validates the page's input, calls a module.              |
| `config.rs`, `json_file.rs`                         | Where the configuration folder is, the settings, and atomic JSON files.                                      |
| `repositories.rs`, `rules.rs`, `jsre.rs`            | The repositories scan and inspection, the naming, branch and tag rules, JavaScript-like regular expressions. |
| `tools.rs`                                          | The tools (VS Code's settings, the custom tools) of `tools.json`, with their checks.                         |
| `views.rs`, `presets.rs`, `themes.rs`               | The views, the presets and the custom themes, with their checks.                                             |
| `images.rs`                                         | The rules' and the tools' icons as data URLs, shrunk, local or downloaded once.                              |
| `github_api.rs`, `git_auth.rs`, `git_profiles.rs`, `github_data.rs` | The GitHub REST and GraphQL calls, the token login and keyring, and the stores of the GitHub tab.            |
| `inspect.rs`, `clone.rs`, `refresher.rs`            | The account inspection, `git clone`, and the background pull requests refresh.                               |
| `actions.rs`, `exchange.rs`                         | The repository actions, and the settings export and import.                                                  |
| `desktop.rs`, `updates.rs`                          | The window, the tray, the notifications and the app's flavor; the check for a new release.                   |
| `test_support.rs`                                   | A small local HTTP server for the tests (test builds only).                                                  |

The contract with the page is `frontend/src/shared/ipc-contract.ts`; `frontend/scripts/ipc-contract.test.ts` checks that the commands registered in `lib.rs` are exactly its commands. [Architecture](../docs/en/contributing/architecture.md) describes the modules and the saved files in detail.

## Standalone usage

The crate builds and is tested without Node.js or pnpm, with a [Rust](https://rustup.rs/) toolchain and [Tauri's system libraries](https://v2.tauri.app/start/prerequisites/) (see [Local usage](../docs/en/contributing/local-usage.md#requirements) for each system). From the repository's root, [Task](https://taskfile.dev) runs the checks:

```sh
task backend:install    # the crates and the Tauri CLI (`cargo install tauri-cli`)
task backend:test
task backend:lint       # rustfmt, Clippy and rustdoc
task backend:typecheck
```

Or cargo itself, from `backend/`:

```sh
cargo test                                          # the unit tests (no network, no keyring)
cargo fmt --check
cargo clippy --all-targets -- -D warnings
RUSTDOCFLAGS="-D warnings" cargo doc --no-deps --document-private-items --open
```

These debug commands don't need the page's bundle. A release build embeds `frontend/out/renderer`: `cargo tauri build` makes it (its `beforeBuildCommand` runs `pnpm build` in `frontend/`), so running or packaging the app needs Node.js and pnpm.

To run the app, use `task run-dev` (`cargo tauri dev`): it serves the page with Vite and rebuilds the app on every change. A bare `cargo run` also works while `task frontend:dev` is running (the page comes from `http://localhost:5173`). Packages are built with `task build-linux`, `build-win` or `build-mac` (`cargo tauri build`, which embeds the page); `task build-system-unpacked` builds the executable alone, at `target/release/grepo`.

The app reads and writes `~/.config/grepo` (the system's config folder, `grepo`). To try it without touching your own configuration, point `XDG_CONFIG_HOME` (Linux) or `HOME` to an empty folder.

## Documentation

- The code is documented with [rustdoc](https://doc.rust-lang.org/rustdoc/): `cargo doc --no-deps --document-private-items --open` renders every module, private ones included (the crate has no public API). The CI fails on a rustdoc warning.
- [AGENT.md](./AGENT.md) holds the Rust, rustdoc and Tauri rules to follow when changing this folder.
- [Architecture](../docs/en/contributing/architecture.md), [code patterns](../docs/en/contributing/code-patterns.md) and [local usage](../docs/en/contributing/local-usage.md) cover the whole project.
