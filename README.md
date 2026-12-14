# Grepo

<p align="center">
  <img src="resources/app-icon.svg" alt="Grepo icon" width="128" height="128">
</p>

<p align="center">
  <b>Backend</b>&nbsp;
  <a href="https://v2.tauri.app/"><img alt="Tauri" src="https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white"></a>
  <a href="https://www.rust-lang.org/"><img alt="Rust" src="https://img.shields.io/badge/Rust-stable-000000?logo=rust&logoColor=white"></a>
  <br>
  <b>Frontend</b>&nbsp;
  <a href="https://vuejs.org/"><img alt="Vue.js" src="https://img.shields.io/badge/Vue.js-3-4FC08D?logo=vuedotjs&logoColor=white"></a>
  <a href="https://www.typescriptlang.org/"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white"></a>
  <a href="https://vite.dev/"><img alt="Vite" src="https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white"></a>
  <a href="https://vitest.dev/"><img alt="Vitest" src="https://img.shields.io/badge/Vitest-2-6E9F18?logo=vitest&logoColor=white"></a>
  <a href="https://pnpm.io/"><img alt="pnpm" src="https://img.shields.io/badge/pnpm-12-F69220?logo=pnpm&logoColor=white"></a>
  <a href="https://eslint.org/"><img alt="ESLint" src="https://img.shields.io/badge/ESLint-10-4B32C3?logo=eslint&logoColor=white"></a>
  <a href="https://prettier.io/"><img alt="Prettier" src="https://img.shields.io/badge/Prettier-3-F7B93E?logo=prettier&logoColor=white"></a>
  <br>
  <b>Docs</b>&nbsp;
  <a href="https://vitepress.dev/"><img alt="VitePress" src="https://img.shields.io/badge/VitePress-1-5C73E7?logo=vitepress&logoColor=white"></a>
  <a href="https://github.com/DavidAnson/markdownlint"><img alt="markdownlint" src="https://img.shields.io/badge/markdownlint-0.24-083FA1?logo=markdown&logoColor=white"></a>
  <br>
  <b>Tooling</b>&nbsp;
  <a href="https://mise.jdx.dev/"><img alt="mise" src="https://img.shields.io/badge/mise-latest-E91E63"></a>
  <a href="https://taskfile.dev/"><img alt="Task" src="https://img.shields.io/badge/Task-3-29E2D5?logo=task&logoColor=white"></a>
</p>

Desktop app for Linux, Windows and macOS (Tauri, Rust, Vue 3, TypeScript) to manage the local repositories of a workspace: browse them as a grid, filter them with regular expressions, and open them on GitHub, CircleCI and VS Code, one at a time or many at once.

![The Repos page, with mock data](docs/en/guide/images/repos-grid.png)

- 🔎 **Your whole workspace at a glance**: Grepo finds every local git repository, shows them as a grid, and lets you search, filter and sort them in an instant. Paste a whole ticket, links included, to find the repositories it refers to.
- 🏷️ **Repositories that organize themselves**: rename and tag them automatically from their names, orgs and paths: no more cryptic folder names, with icons from your files or the web if you like. Style each tag your way: background, text and border.
- 🚀 **One click, anywhere**: jump to a repository on its git provider (GitHub, GitLab, Gitea…), CircleCI, VS Code or your own tools (a command per tool, set in Settings → Tools), or open a whole selection at once.
- ☁️ **Your git accounts, in sync**: add GitHub, GitLab or Gitea profiles in Settings → Git; see the repositories your teams own and clone the missing ones without leaving the app.
- 🔀 **Your pull requests, one search away**: list the pull requests awaiting your review or made by you, refresh them in the background, and see them as counts on your repositories.
- 🔄 **Stays up to date**: Grepo tells you when a release is out, and installs it (signed) from Settings → Updates, after showing you its changelog.
- 🎨 **Make it yours**: pick one of the included themes, or create your own with color pickers or CSS, previewed live on mock pages of the app.
- 🤝 **Share your setup**: export your rules, views, presets and themes and import them on a colleague's computer in seconds.
- ⬆️ **Release notice**: Grepo tells you when a new release is out and links to it.

🌈 [Read the complete Documentation here](https://cimourdain.github.io/grepo/)

## TLDR

1. Download the file for your system from the [latest release](https://github.com/cimourdain/grepo/releases/latest): the AppImage (Linux), the installer or portable executable (Windows) or the disk image (macOS).
2. Install it by following the [install guide](docs/en/guide/install.md), which has the steps for each system and a script doing them.
