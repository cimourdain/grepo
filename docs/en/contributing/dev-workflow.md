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

The rules are those of `@commitlint/config-conventional` (`commitlint.config.cjs`). The **Conventional Commits** workflow checks the commits of every pull request.

## Continuous integration

`.github/workflows/ci.yml` runs on every pull request and every push to `main`, in parallel jobs: lint (ESLint and Markdown lint), Rust lint (`cargo fmt --check`, clippy and rustdoc), type check (`tsc`, `vue-tsc` and `cargo check`), tests (Vitest and `cargo test`), and the Linux build (`pnpm build:linux`, on an Ubuntu runner), the macOS build (`pnpm build:mac`, on a macOS runner) and the Windows build (`pnpm build:win`, on a Windows runner: Tauri builds each package on its own system), whose files are kept as a workflow artifact for seven days to try them; nothing is published). A push to `main` runs the lint, Rust lint, type check and test jobs only: after a merge, packages are built only by the release workflow, when a release pull request was merged. A pull request from a release-please branch skips every job: it only bumps the version and the changelog.

## Releases

[release-please](https://github.com/googleapis/release-please) manages releases (`.github/workflows/release.yml`, configured by `.release/release-please-config.json` and `.release/release-please-manifest.json`):

1. On every push to `main`, it opens (or updates) a **release pull request** that bumps the version in `package.json` and writes the `CHANGELOG.md` entry from the Conventional Commits since the last release.
2. Merging that pull request tags `v<version>` and creates the GitHub release. The workflow then adds to its notes a link to the documentation site (its home page only, so that reorganizing the pages breaks no released link).
3. The same workflow then builds the Linux AppImage, the Windows installer and portable executable and the macOS disk images from the tag and attaches them to the release (`Grepo-<version>.AppImage`, `Grepo-Setup-<version>.exe`, `Grepo-<version>-portable.exe`, `Grepo-<version>-arm64.dmg`, `Grepo-<version>-x64.dmg`). The app has no self-update: Tauri's updater needs a signing key of the project, which doesn't exist yet, so installed apps only tell that a release exists and link to it.

Never edit the version or `CHANGELOG.md` by hand. The packages are unsigned (not notarized on macOS).

## Documentation

The site is built by VitePress from `docs/en/` (`make docs-dev` serves it locally, `make build-docs` builds it, failing on a dead link). Its favicon is the app's icon, read from `resources/app-icon.svg` at build time (`make docs-dev` shows the orange `app-icon-dev.svg` with the title **Grepo - DEV**, `make build-docs` the light blue `app-icon-local.svg` with the title **Grepo - Local Build**; the CI's `pnpm docs:build` keeps the purple one and the plain name). `.github/workflows/docs.yml` builds it on every pull request that touches `docs/` or that icon and, on every push to `main`, deploys it to **GitHub Pages**. Once, in the repository's **Settings → Pages**, set the source to **GitHub Actions**. The site is served under `/<repository>/`: the workflow sets `DOCS_BASE` to that path.
