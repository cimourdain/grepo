# Development workflow

## Commit messages

Commits follow [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): subject`, for example `feat(repos): add a tag color per rule` or `fix(settings): keep the filters when a preset is visited`. The types release-please reads:

| Type                                   | Release effect                 | Changelog section |
| -------------------------------------- | ------------------------------ | ----------------- |
| `feat`                                 | minor bump                     | Features          |
| `fix`                                  | patch bump                     | Bug Fixes         |
| `perf`, `revert`, `refactor`           | patch bump (when user-visible) | their own section |
| `docs`, `test`, `build`, `ci`          | listed in the changelog        | their own section |
| `chore`, `style`                       | hidden from the changelog      |                   |
| any type with `!` or `BREAKING CHANGE` | major bump (minor while `0.x`) | Features / Fixes  |

The rules are those of `@commitlint/config-conventional` (`.github/commitlint.config.cjs`). The **Conventional Commits** workflow checks the commits of every pull request. The header is at most 100 characters; the type is one of `build`, `chore`, `ci`, `docs`, `feat`, `fix`, `perf`, `refactor`, `revert`, `style` or `test`; the subject isn't capitalized and has no final period. `task lint-commits` runs the same check on your branch (the commits after `origin/main`, or after `BASE=<branch>`) before you push: it installs commitlint in a temporary folder, so it needs network access.

## Continuous integration

`.github/workflows/ci.yml` runs on every pull request and every push to `main`, in parallel jobs, each running the [Task](https://taskfile.dev) commands of [Local usage](./local-usage.md):

- `check-doc`: the Markdown lint;
- `check-front`: ESLint, `tsc`, `vue-tsc` and Vitest (Node only);
- `check-backend`: `cargo fmt --check`, clippy, rustdoc, `cargo check` and `cargo test` (Rust only, no Tauri CLI);
- `build-linux`, `build-win`, `build-mac`: the packages, built on their own system. They are built **for speed** (`FAST=true`: no link-time optimization; `TYPECHECK=false`: the check jobs already did it; one macOS processor, the runner's) so that a pull request's CI stays around three minutes once the caches are warm. The files are kept as a workflow artifact for seven days to try them; nothing is published. The packages of a release are made by the release workflow, with the full optimization and both macOS processors.

A pull request that changes none of the files the packages are made of (`backend/`, `frontend/`, `resources/`, `Taskfile.yml`, `version.txt`, the CI's own setup) skips the three builds: the `changes` job decides it with a `git diff`, so a documentation-only pull request only runs the checks. On a pull request the Linux build only compiles the executable (no AppImage bundling, the slowest step of the job), and keeps it as the `grepo-linux` artifact. On `main`, the builds only run for the push that merges a release-please pull request (its commit message starts with `chore(main): release`), and then build the AppImage too. A cache is only visible to its own branch and to the base branch, so a pull request's first build can be cold (10 to 18 minutes) until its own branch has a cache. A weekly run of the CI (Monday, also runnable by hand from the Actions tab) builds everything on `main` to keep that cache warm, since GitHub evicts caches unused for a week. A cache made by a pull request is not visible to `main`, only the other way round. A pull request from a release-please branch skips every job: it only bumps the version and the changelog.

The jobs share the setup in `.github/actions/setup-build`: it installs Task, and only what the job asks for: Node and the dependencies (`node`), Rust with its cache and the compile-time system libraries (`rust`), the Tauri CLI and the bundling tools (`package`, the release jobs only). The Linux system libraries are installed from a cache of the apt packages (`awalsh128/cache-apt-pkgs-action`). The Rust cache has one key per kind of job (`backend` for the checks, `backend-build` for the pull request builds, `backend-release` for the release), because they compile different profiles and share nothing: each pull request fills its own and restores the one of `main`, when there is one. The bundler's downloaded tools (AppImage, NSIS) and the Tauri CLI are cached too.

## Releases

[release-please](https://github.com/googleapis/release-please) manages releases (`.github/workflows/release.yml`, configured by `.release/release-please-config.json` and `.release/release-please-manifest.json`):

1. On every push to `main`, it opens (or updates) a **release pull request** that bumps the version (`version.txt`, `frontend/package.json`) and writes the `CHANGELOG.md` entry from the Conventional Commits since the last release.
2. Merging that pull request tags `v<version>` and creates the GitHub release. The workflow then adds to its notes a link to the documentation site (its home page only, so that reorganizing the pages breaks no released link).
3. The same workflow then builds the Linux AppImage, the Windows installer and portable executable and the macOS disk images from the tag and attaches them to the release (`Grepo-<version>.AppImage`, `Grepo-Setup-<version>.exe`, `Grepo-<version>-portable.exe`, `Grepo-<version>-arm64.dmg`, `Grepo-<version>-x64.dmg`). The packages the app's updater downloads are **signed** with the update key (`UPDATER=true`, the repository secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`), and their `.sig` files are attached too (`Grepo-<version>.AppImage`, `Grepo-Setup-<version>.exe`, `Grepo-<version>-arm64.app.tar.gz`, `Grepo-<version>-x64.app.tar.gz`). The last job, `update-manifest`, first writes the update manifests of the Linux and Windows packages, `latest-linux.yml` (the AppImage) and `latest.yml` (the installer), with each package's SHA-512 and size (`frontend/scripts/update-yml.mjs`), and attaches them. It then writes `latest.json` from the signatures (`frontend/scripts/update-manifest.mjs`) and attaches it, last: the app only takes a release for published once every file of its system is attached, `latest.json` included (`required_assets` in `backend/src/updates.rs`), so a release being built is not offered yet. installed release builds read it at `https://github.com/cimourdain/grepo/releases/latest/download/latest.json` (the endpoint of `backend/tauri.conf.json`, with the public key) to update themselves from Settings → Updates. See [the update key](#the-update-key).

Never edit the version or `CHANGELOG.md` by hand. The packages have no developer certificate (the macOS app is only signed ad hoc, and isn't notarized): only the update packages carry the update key's signature.

### The update key

The in-app update ([Tauri's updater](https://v2.tauri.app/plugin/updater/)) trusts one key pair: the **public** key is in `backend/tauri.conf.json` (`plugins.updater.pubkey`), the **private** key and its password are the repository secrets named above. Keep a backup of the private key: without it no release can be signed that installed apps accept, and they would have to be reinstalled by hand. To rotate it, `cargo tauri signer generate -w <file>`, replace the two secrets and the public key, and release: apps installed before the rotation can only update by hand. Signing is never needed to build or run the app: a build without `UPDATER=true` (every `task build-*` by default, and the pull requests' builds) makes no update package, and a local or development build never installs updates (`canInstall` is false).

## Documentation

The site is built by VitePress from `docs/en/` (`task docs-dev` serves it locally, `task build-docs` builds it, failing on a dead link). Its favicon is the app's icon, read from `resources/app-icon.svg` at build time (`task docs-dev` shows the orange `app-icon-dev.svg` with the title **Grepo - DEV**, `task build-docs` the light blue `app-icon-local.svg` with the title **Grepo - Local Build**; the CI runs `task build-docs BUILD_FLAVOR=release`, which gives the purple one and the plain name; `task docs:build` alone ignores that variable). `.github/workflows/docs.yml` builds it on every pull request that touches `docs/` or that icon and, on every push to `main`, deploys it to **GitHub Pages**. Once, in the repository's **Settings → Pages**, set the source to **GitHub Actions**. The site is served under `/<repository>/`: the workflow sets `DOCS_BASE` to that path.
