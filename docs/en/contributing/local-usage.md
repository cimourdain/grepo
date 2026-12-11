# Local usage

## Prerequisites

- Node.js 26.13.1 or later (`engines` in `package.json`) and [nvm](https://github.com/nvm-sh/nvm): the Makefile sources nvm and switches to that Node version before each command (`nvm install 26` once).
- [pnpm](https://pnpm.io/), pinned by `packageManager` in `package.json`. Don't commit a `package-lock.json` or `yarn.lock`.
- A stable [Rust](https://rustup.rs/) toolchain (`rustup`, with `rustfmt` and `clippy`) for the app in `src/backend/`.
- On Linux, the libraries Tauri's webview needs (see [Tauri's prerequisites](https://v2.tauri.app/start/prerequisites/#linux)): on Debian and Ubuntu `libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`, `libssl-dev`, `libdbus-1-dev` and `build-essential`. On Windows, the Visual Studio C++ build tools and WebView2 (included in Windows 11). On macOS, the Xcode command line tools.

## Commands

| Make target                  | Script              | Purpose                                                                                                                                                         |
| ---------------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `make install`               | `pnpm install`      | Install the JavaScript dependencies (`pnpm install`) and download the Rust crates (`cargo fetch --locked`).                                                                                                               |
| `make tests`                 | `pnpm test`         | Vitest (shared and `scripts/` in node, renderer in `happy-dom`), then `cargo test` for the app.                                                                                                   |
| `make lint`                  | `pnpm lint`         | ESLint (`--fix`), the Markdown lint, then `cargo fmt --check` and `cargo clippy -D warnings`.                                                                                                                        |
| `make typecheck`             | `pnpm typecheck`    | `tsc` on shared and the scripts, `vue-tsc` on the renderer, `cargo check` on the app.                                                                                                        |
| `make run-dev`               | `pnpm dev`          | `tauri dev`: Vite hot-reloads the renderer, cargo rebuilds the app.                                                                                                                            |
| `make docs-dev`              | `pnpm docs:dev`     | Serve the documentation site locally (VitePress, hot reload, `http://localhost:5173`).                                                                          |
| `make build-system-unpacked` | `pnpm build`        | Typecheck, bundle the renderer and build the app without a package for the system running it (`src/backend/target/release/grepo`, `grepo.exe` on Windows). |
| `make build-linux`           | `pnpm build:linux`  | Typecheck, build and package the Linux x64 AppImage (`dist/Grepo-<version>.AppImage`).                                                                            |
| `make run-build-linux`       | `pnpm build:linux`  | `make build-linux`, then run the AppImage detached from the terminal.                                                                                           |
| `make build-win`             | `pnpm build:win`    | Typecheck, build and package the Windows x64 NSIS installer (`dist/Grepo-Setup-<version>.exe`) and portable executable (`dist/Grepo-<version>-portable.exe`).     |
| `make run-build-win`         | `pnpm build:win`    | `make build-win`, then start the portable executable. Only works on Windows.                                                                                    |
| `make build-mac`             | `pnpm build:mac`    | Typecheck, build and package the macOS disk images (`dist/Grepo-<version>-arm64.dmg` and `-x64.dmg`). Only works on macOS.                                        |
| `make run-build-mac`         | `pnpm build:mac`    | `make build-mac`, then start the app built for this Mac. Only works on macOS.                                                                                   |
| `make build-docs`            | `pnpm docs:build`   | Build the documentation site into `docs/.vitepress/dist`; a dead link fails it.                                                                                 |
| `make run-build-docs`        | `pnpm docs:preview` | Build the documentation site, then serve the built one.                                                                                                         |

## Notes

- The packages are built by the Tauri bundler (`scripts/tauri-build.mjs` runs `tauri build`, then `scripts/collect-artifacts.mjs` copies the AppImage, the NSIS installer, the portable executable and the disk images into `dist/` under the names the install scripts expect). Each package is built **on its own system** (the CI uses an Ubuntu, a Windows and a macOS runner): Tauri doesn't cross-compile the bundles.
- The first Rust build takes several minutes; `src/backend/target/` is ignored by git.
- The Windows build needs the Visual Studio C++ build tools and downloads the NSIS tools on its first run. The installed app and the installer need WebView2, which the installer downloads when it is missing; the portable executable doesn't install it, so it needs it already present (Windows 11 has it).
- `make build-mac` needs macOS. Nothing is signed with a developer certificate nor notarized.
- `make run-dev` is told apart from an installed app: it is named **Grepo - DEV** and has an orange icon (`resources/app-icon-dev.svg`). It still uses the same configuration folder.
- What `make build-*` and `make run-build-*` build is a **local build**: the app is named **Grepo - Local Build** with a light blue icon (`resources/app-icon-local.svg`), and so are the documentation site's title and favicon (`make build-docs`). The Makefile sets `GREPO_BUILD=local`, which makes `scripts/tauri-build.mjs` add `src/backend/tauri.local.conf.json` (name, identifier, icons) and the Rust side read the flavor at compile time. The CI runs the pnpm scripts without it, so it builds releases: plain name, purple icon. Output file names are the same.
- Each colored icon has a PNG rendered from its SVG: `rsvg-convert resources/app-icon-local.svg -o resources/app-icon-local.png` (same for `-dev`). `src/backend/icons/` is generated from the release icon with `pnpm tauri icon resources/app-icon.png`.
- The webview's own data (caches, local storage) lives in the system's app data folder for the app's identifier, not in the configuration folder.
