# Local usage

Grepo is three projects in one repository, each with its own tools and folder. The repository's root holds none of them: it holds the commands (`Taskfile.yml`), the shared assets (`resources/`) and the CI.

| Folder      | What                                                     | Tools                                          |
| ----------- | -------------------------------------------------------- | ---------------------------------------------- |
| `frontend/` | The page: Vue 3, TypeScript                              | Node.js, pnpm (Vite, Vitest, ESLint, Prettier) |
| `backend/`  | The app: Rust, [Tauri 2](https://v2.tauri.app/)          | Rust (cargo), the Tauri CLI, system libraries  |
| `docs/`     | The documentation site (VitePress) and the Markdown lint | Node.js, pnpm                                  |

The commands are the same on Linux, Windows and macOS. They are run by [Task](https://taskfile.dev) (`task <name>`), which brings its own shell: nothing here needs bash, `make` or WSL on Windows.

## Requirements

Everything below is needed to work on the whole project. To work on one folder only, see [Working on one folder](#working-on-one-folder).

| Requirement                                | Version                                                                                  | Used for                                                                                                             |
| ------------------------------------------ | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| [git](https://git-scm.com/)                | any recent                                                                               | Cloning; Grepo itself calls it.                                                                                      |
| [mise](https://mise.jdx.dev) (recommended) | any recent                                                                               | Installs the pinned Node.js, pnpm, Rust and Task in one command ([below](#install-everything-with-mise-any-system)). |
| [Task](https://taskfile.dev/installation/) | 3                                                                                        | Running every command of the repository.                                                                             |
| [Node.js](https://nodejs.org/)             | 26.13.1 or later (`engines` of `frontend/package.json`)                                  | The page, the docs, the packaging scripts.                                                                           |
| [pnpm](https://pnpm.io/installation)       | 10 or later: it switches itself to the `packageManager` version of the package           | The page's and the docs' dependencies.                                                                               |
| [Rust](https://rustup.rs/) (rustup)        | stable, with `rustfmt` and `clippy` (`backend/rust-toolchain.toml` asks rustup for them) | The app.                                                                                                             |
| System libraries of the webview            | see below                                                                                | Compiling and running the app.                                                                                       |

The Tauri CLI (`cargo tauri`, version 2) is not a requirement: `task install` installs it with `cargo install tauri-cli` (a few minutes, once), and skips it when it is already there.

`task doctor` prints the version of each tool, and which one is missing.

### Install everything with mise (any system)

[mise](https://mise.jdx.dev) installs the pinned Node, pnpm, Rust and Task in one command, from `mise.toml`. It doesn't install the system libraries or, on Windows, the C++ build tools: do that first, per system below.

1. Install mise: `curl https://mise.run | sh` (Linux), `brew install mise` (macOS) or `winget install jdx.mise` (Windows), and [activate it in your shell](https://mise.jdx.dev/getting-started.html).
2. In the repository: `mise install`, then `task install`.

Otherwise, install each tool as follows.

### Linux

1. The libraries Tauri's webview links to ([Tauri's list](https://v2.tauri.app/start/prerequisites/#linux) for other distributions):

   ```sh
   # Debian, Ubuntu
   sudo apt install build-essential curl wget file libwebkit2gtk-4.1-dev libxdo-dev libssl-dev \
     libayatana-appindicator3-dev librsvg2-dev libdbus-1-dev patchelf \
     gstreamer1.0-plugins-base gstreamer1.0-plugins-good
   # Arch
   sudo pacman -S --needed base-devel curl wget file webkit2gtk-4.1 xdotool openssl \
     libayatana-appindicator librsvg dbus patchelf gst-plugins-base gst-plugins-good
   # Fedora
   sudo dnf install webkit2gtk4.1-devel openssl-devel curl wget file libxdo-devel \
     libappindicator-gtk3-devel librsvg2-devel dbus-devel patchelf \
     gstreamer1-plugins-base gstreamer1-plugins-good
   ```

2. Task: `sudo snap install task --classic`, `sudo pacman -S go-task`, `brew install go-task`, or `sh -c "$(curl --location https://taskfile.dev/install.sh)" -- -d -b ~/.local/bin`.
3. Node.js 26 (for example with [nvm](https://github.com/nvm-sh/nvm): `nvm install 26`) and pnpm (`npm install -g pnpm`, or `curl -fsSL https://get.pnpm.io/install.sh | sh -`).
4. Rust: `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`. Make sure `~/.cargo/bin` is in your `PATH` (rustup adds it; a distribution's `cargo` package doesn't): `cargo install` puts the Tauri CLI there.

### Windows

Run the commands in PowerShell, Command Prompt or Git Bash: Task works the same in all of them.

1. The C++ build tools and the webview. Install the [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with the **Desktop development with C++** workload:

   ```powershell
   winget install Microsoft.VisualStudio.2022.BuildTools --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
   ```

   WebView2 is part of Windows 11. On Windows 10, install it: `winget install Microsoft.EdgeWebView2Runtime`.

2. The tools:

   ```powershell
   winget install Git.Git Task.Task OpenJS.NodeJS pnpm.pnpm Rustlang.Rustup
   ```

   `winget install OpenJS.NodeJS` installs the latest Node.js: check `node --version` is 26.13.1 or later, or use [nvm-windows](https://github.com/coreybutler/nvm-windows) or mise. Open a new terminal afterwards, so the `PATH` is up to date.

3. Rust's default `x86_64-pc-windows-msvc` toolchain is the one to use. Keep the repository in a short path (such as `C:\dev\grepo`): long paths break some build tools.

Git for Windows may convert line endings on checkout: `.gitattributes` asks for LF, so leave `core.autocrlf` alone.

### macOS

1. The Xcode command line tools: `xcode-select --install`.
2. The tools, with [Homebrew](https://brew.sh): `brew install go-task node@26 pnpm rustup`, then `rustup default stable` (and put `node@26` in your `PATH` as Homebrew says).
3. To build the disk images of both processors (`task build-mac`): `rustup target add aarch64-apple-darwin x86_64-apple-darwin`.

## Installation

From the repository's root, once, and after a change of the dependencies:

```sh
task install
```

This runs `pnpm install` in `frontend/` and in `docs/`, then `cargo fetch` and the installation of the Tauri CLI. The first run of the app compiles several hundred crates: it takes several minutes. Later builds are incremental.

## Commands

`task` alone lists every task with its description. The root tasks run a step for the whole project:

| Task                         | Purpose                                                                                                                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `task install`               | Install the dependencies of the page and the docs, the crates, and the Tauri CLI.                                                                                         |
| `task doctor`                | Show the version of each tool.                                                                                                                                            |
| `task tests`                 | Vitest (shared helpers and checks of the repository's files in node, the page in `happy-dom`), then `cargo test`.                                                         |
| `task lint`                  | ESLint (`--fix`; `task lint FIX=false` only reports), the Markdown lint, then `cargo fmt --check`, Clippy and rustdoc, all with no warning allowed.                       |
| `task typecheck`             | `tsc` on the shared helpers and the scripts, `vue-tsc` on the page, `cargo check` on the app.                                                                             |
| `task format`                | Prettier on the repository's files, `cargo fmt` on the app.                                                                                                               |
| `task run-dev`               | Development: Vite serves the page with hot reload, cargo rebuilds the app.                                                                                                |
| `task docs-dev`              | Serve the documentation site with hot reload, at `http://localhost:5173`.                                                                                                 |
| `task build-system-unpacked` | Typecheck, then build the app's executable for this system, without a package (`backend/target/release/grepo`, `grepo.exe` on Windows).                                   |
| `task build-linux`           | Typecheck, build and package the Linux x64 AppImage (`dist/Grepo-<version>.AppImage`). On Linux.                                                                          |
| `task run-build-linux`       | `task build-linux`, then run the AppImage detached from the terminal.                                                                                                     |
| `task build-win`             | Typecheck, build and package the Windows x64 NSIS installer (`dist/Grepo-Setup-<version>.exe`) and portable executable (`dist/Grepo-<version>-portable.exe`). On Windows. |
| `task run-build-win`         | `task build-win`, then start the portable executable.                                                                                                                     |
| `task build-mac`             | Typecheck, build and package the macOS disk images (`dist/Grepo-<version>-arm64.dmg` and `-x64.dmg`). On macOS.                                                           |
| `task run-build-mac`         | `task build-mac`, then start the app built for this Mac.                                                                                                                  |
| `task build-docs`            | Build the documentation site into `docs/.vitepress/dist`; a dead link fails it.                                                                                           |
| `task run-build-docs`        | Build the documentation site, then serve the built one.                                                                                                                   |

Each folder's tasks are also reachable alone, with the folder as prefix: `task frontend:test`, `task backend:lint`, `task docs:build`... (`task --list-all` shows them). Variables change what a root task does, for example `task build-linux BUILD_FLAVOR=release TYPECHECK=false FAST=true` (what the CI runs on a pull request):

| Variable       | Values                                                                   | Effect                                                                                                                                                 |
| -------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `BUILD_FLAVOR` | `local` (default), `release`                                             | The name and icon of what `build-*` and `build-docs` make, see [Notes](#notes).                                                                        |
| `FAST`         | `false` (default), `true`                                                | `true` skips link-time optimization and uses parallel code generation: a much faster build, for a bigger and slower executable. Releases don't use it. |
| `TYPECHECK`    | `true` (default), `false`                                                | `false` skips the type check a `build-*` starts with.                                                                                                  |
| `MAC_TARGETS`  | both processors (default), `aarch64-apple-darwin`, `x86_64-apple-darwin` | The disk images `build-mac` makes.                                                                                                                     |
| `FIX`          | `true` (default), `false`                                                | `task lint FIX=false` only reports what ESLint can fix.                                                                                                |

Give a variable to a root task (`task build-linux`, `task lint`), not to one of a folder (`task backend:package-linux`): the root passes them on.

### Working on one folder

- **`frontend/`** needs Node.js and pnpm only (no Rust): `task frontend:install docs:install`, then `task frontend:test`, `task frontend:lint`, `task frontend:typecheck`. Its tests also read the files of `backend/`, `docs/` and `.github/` (they check the contract with the app, the theme data and the documentation), and load the docs site's configuration: that is why `docs:install` is needed too.
- **`backend/`** needs Rust only for the checks (no Node): `task backend:fetch` (the crates), then `task backend:test`, `task backend:lint`, `task backend:typecheck`. Running or packaging the app builds the page too, so it needs Node and pnpm, and the Tauri CLI (`task backend:install-tauri-cli`, part of `task install`): `task run-dev`.
- **`docs/`** needs Node.js and pnpm only: `task docs:install`, then `task docs:dev`, `task docs:build`, `task docs:lint`.

## Notes

- Each package is built **on its own system** (the CI uses an Ubuntu, a Windows and a macOS runner): Tauri doesn't cross-compile the bundles. `task build-*` for another system does nothing.
- The packages are made by the Tauri bundler. `frontend/scripts/collect-artifacts.mjs` then copies the AppImage, the NSIS installer, the portable executable and the disk images into `dist/`, under the names the install scripts expect.
- The Windows build downloads the NSIS tools on its first run. The installed app and the installer need WebView2, which the installer downloads when it is missing; the portable executable doesn't install it, so it needs it already present (Windows 11 has it).
- Nothing is signed with a developer certificate, nor notarized.
- `task run-dev` is told apart from an installed app: it is named **Grepo - DEV** and has an orange icon (`resources/app-icon-dev.svg`). It still uses the same configuration folder.
- What `task build-*` and `task run-build-*` build is a **local build**: the app is named **Grepo - Local Build** with a light blue icon (`resources/app-icon-local.svg`), and so are the documentation site's title and favicon (`task build-docs`). The default `BUILD_FLAVOR=local` of the root `Taskfile.yml` sets `GREPO_BUILD=local`, which adds `backend/tauri.local.conf.json` (name, identifier, icons) to the build and makes the Rust side read the flavor at compile time. The CI passes `BUILD_FLAVOR=release`, so it builds releases: plain name, purple icon. Output file names are the same.
- Each colored icon has a PNG rendered from its SVG: `rsvg-convert resources/app-icon-local.svg -o resources/app-icon-local.png` (same for `-dev`). `backend/icons/` is generated from the release icon with `cargo tauri icon resources/app-icon.png`.
- The webview's own data (caches, local storage) lives in the system's app data folder for the app's identifier, not in the configuration folder.
- The version is set by release-please in `version.txt` and `frontend/package.json`: never edit it by hand.
