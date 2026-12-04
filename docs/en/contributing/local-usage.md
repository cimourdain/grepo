# Local usage

## Prerequisites

- Node.js 26.13.1 or later (`engines` in `package.json`) and [nvm](https://github.com/nvm-sh/nvm): the Makefile sources nvm and switches to that Node version before each command (`nvm install 26` once).
- [pnpm](https://pnpm.io/), pinned by `packageManager` in `package.json`. Don't commit a `package-lock.json` or `yarn.lock`.

## Commands

| Make target                  | Script              | Purpose                                                                                                                                                         |
| ---------------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `make install`               | `pnpm install`      | Install the dependencies and the Electron binary.                                                                                                               |
| `make tests`                 | `pnpm test`         | Vitest: main, shared (node) and renderer (`happy-dom`) tests.                                                                                                   |
| `make lint`                  | `pnpm lint`         | ESLint (`--fix`) then the Markdown lint.                                                                                                                        |
| `make typecheck`             | `pnpm typecheck`    | `tsc` on main/preload/shared, `vue-tsc` on the renderer.                                                                                                        |
| `make run-dev`               | `pnpm dev`          | Development, hot-reloading renderer.                                                                                                                            |
| `make docs-dev`              | `pnpm docs:dev`     | Serve the documentation site locally (VitePress, hot reload, `http://localhost:5173`).                                                                          |
| `make build-system-unpacked` | `pnpm build`        | Typecheck, bundle, package an unpacked app for the system running it (`dist/linux-unpacked/` on Linux, `dist/win-unpacked/` on Windows, `dist/mac*/` on macOS). |
| `make build-linux`           | `pnpm build:linux`  | Typecheck, bundle, package the Linux x64 AppImage (`dist/Grepo-<version>.AppImage`).                                                                            |
| `make run-build-linux`       | `pnpm build:linux`  | `make build-linux`, then run the AppImage detached from the terminal.                                                                                           |
| `make build-win`             | `pnpm build:win`    | Typecheck, bundle, package the Windows x64 NSIS installer (`dist/Grepo-Setup-<version>.exe`) and portable executable (`dist/Grepo-<version>-portable.exe`).     |
| `make run-build-win`         | `pnpm build:win`    | `make build-win`, then start the portable executable. Only works on Windows.                                                                                    |
| `make build-mac`             | `pnpm build:mac`    | Typecheck, bundle, package the macOS disk images (`dist/Grepo-<version>-arm64.dmg` and `-x64.dmg`). Only works on macOS.                                        |
| `make run-build-mac`         | `pnpm build:mac`    | `make build-mac`, then start the app built for this Mac. Only works on macOS.                                                                                   |
| `make build-docs`            | `pnpm docs:build`   | Build the documentation site into `docs/.vitepress/dist`; a dead link fails it.                                                                                 |
| `make run-build-docs`        | `pnpm docs:preview` | Build the documentation site, then serve the built one.                                                                                                         |

## Notes

- `make build-mac` needs macOS (its `codesign` and `hdiutil` tools); the CI uses a macOS runner. Without a developer certificate, `scripts/mac-adhoc-sign.cjs` (an `afterPack` hook, also run by `make build-system-unpacked` on a Mac) signs the app ad hoc, and it isn't notarized.
- `make build-win` builds the Windows installer and portable executable. The app has no native module, so nothing is rebuilt per platform. Build it **on Windows** (the CI uses a Windows runner): from Linux, electron-builder's NSIS target needs [Wine](https://www.winehq.org/) installed, and without it fails with `wine is required` (`ERR_ELECTRON_BUILDER_CANNOT_EXECUTE`). The first run downloads Electron's Windows build and the NSIS tools. The packaging config (`electron-builder.yml`) sets `win.signAndEditExecutable: false`, so the `.exe` itself keeps Electron's icon (the installer and shortcuts use the app's). Nothing is signed or published.

- `make run-dev` is told apart from an installed app: it is named **Grepo - DEV** and has an orange icon (`resources/app-icon-dev.svg`). It still uses the same configuration folder.
- What `make build-*` and `make run-build-*` build is a **local build**: the app is named **Grepo - Local Build** with a light blue icon (`resources/app-icon-local.svg`), and so are the documentation site's title and favicon (`make build-docs`). The Makefile sets `GREPO_BUILD=local` and packages with `electron-builder.local.yml`. The CI runs the pnpm scripts without either, so it builds releases: plain name, purple icon. Output file names are the same.
- Each colored icon has a PNG rendered from its SVG: `rsvg-convert resources/app-icon-local.svg -o resources/app-icon-local.png` (same for `-dev`).
- `ELECTRON_RUN_AS_NODE`, set in some editors' terminals, makes Electron start as plain Node: the Makefile unsets it.
- The sandboxed preload script can't `require()` packages: `electron.vite.config.ts` bundles its dependencies (no `externalizeDepsPlugin()` for `preload`).
- Electron's own data (caches, local storage) lives in `~/.config/grepo`, the default configuration folder, next to the app's JSON files.
