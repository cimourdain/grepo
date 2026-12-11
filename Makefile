# Runs pnpm commands directly on the host, pinned to this repo's Node/pnpm
# versions — read from package.json (see NODE_VERSION/PNPM_VERSION below)
# so they never drift out of sync with it.
#
# Switches to the right Node version via nvm before running each command,
# so contributors don't need to `nvm use` by hand first — they do need
# nvm itself, and a matching Node version already installed in it
# (`nvm install <version>`). The Rust app is built by cargo: it needs the Rust toolchain
# (rustup) and, on Linux, Tauri's system libraries (see docs/en/contributing/local-usage.md).
#
# Usage:
#   make install          # pnpm install
#
#   Dev workflow
#   make tests            # pnpm test (Vitest, then cargo test)
#   make lint             # ESLint + Markdown lint + rustfmt and Clippy
#   make typecheck        # type check the page and the scripts
#   make run-dev          # pnpm dev (tauri dev)
#   make docs-dev         # serve the documentation site locally (VitePress, with hot reload)
#
#   Build and run the builds
#   make build-system-unpacked # build the app's executable for this system, no package (pnpm build)
#   make build-linux      # build the Linux AppImage (pnpm build:linux)
#   make run-build-linux  # build the AppImage, then run it detached from the terminal
#   make build-win        # build the Windows installer and portable exe (pnpm build:win)
#   make run-build-win    # build them, then run the portable exe (on Windows only)
#   make build-mac        # build the macOS disk images (pnpm build:mac, on macOS only)
#   make run-build-mac    # build them, then run the app (on macOS only)
#   make build-docs       # build the documentation site (fails on a dead link)
#   make run-build-docs   # build the documentation site, then serve the built site

SHELL := /bin/bash

# Read from package.json's "engines.node" (major version only, e.g. "26")
# and "packageManager" (e.g. "10.34.7") fields, so these never need manual
# syncing when those fields are bumped.
NODE_VERSION := $(shell sed -nE 's/.*"node":[[:space:]]*">=?([0-9]+)\.[0-9]+\.[0-9]+.*/\1/p' package.json)
PNPM_VERSION := $(shell sed -nE 's/.*"packageManager":[[:space:]]*"pnpm@([^"]+)".*/\1/p' package.json)

# The AppImage `pnpm build:linux` makes, named after package.json's "version".
APP_VERSION := $(shell sed -nE 's/^[[:space:]]*"version":[[:space:]]*"([^"]+)".*/\1/p' package.json)
APPIMAGE_PATH := dist/Grepo-$(APP_VERSION).AppImage
# The portable executable `pnpm build:win` makes.
PORTABLE_EXE_PATH := dist/Grepo-$(APP_VERSION)-portable.exe
# The app `pnpm build:mac` leaves for this Mac's processor (Apple Silicon or Intel); a local build
# has the local name.
MAC_TRIPLE := $(if $(filter arm64,$(shell uname -m)),aarch64-apple-darwin,x86_64-apple-darwin)
MAC_APP_PATH := src/backend/target/$(MAC_TRIPLE)/release/bundle/macos/Grepo - Local Build.app

# Where nvm is installed; respects an already-exported $NVM_DIR (e.g. a
# non-default install location) and falls back to the conventional path.
NVM_DIR ?= $(HOME)/.nvm

# Sourced at the start of every recipe to switch to NODE_VERSION before
# running pnpm, so contributors don't need to `nvm use` by hand.
# `nvm use` leaves an nvm bin directory already in $PATH where it is, so another version manager's
# shims (asdf, ...) listed before it would still win: the nvm bin is put first explicitly.
NVM_USE := . $(NVM_DIR)/nvm.sh && nvm use $(NODE_VERSION) >/dev/null && PATH="$$(dirname "$$(nvm which $(NODE_VERSION))"):$$PATH"

.PHONY: install tests lint typecheck run-dev docs-dev build-system-unpacked build-linux run-build-linux build-win run-build-win build-mac run-build-mac build-docs run-build-docs

# The JavaScript dependencies, then the Rust crates of src/backend (needs the Rust toolchain).
install:
	$(NVM_USE) && pnpm install && pnpm install:rust

## Dev workflow targets

# Vitest (the page, src/shared, scripts/) then `cargo test` (src/backend).
tests:
	$(NVM_USE) && pnpm test

# ESLint, the Markdown lint, then rustfmt, clippy and rustdoc on src/backend.
lint:
	$(NVM_USE) && pnpm lint

# tsc and vue-tsc on the TypeScript, `cargo check` on src/backend.
typecheck:
	$(NVM_USE) && pnpm typecheck

# The first run compiles the Rust app: it takes a few minutes. `tauri dev` serves the page with
# Vite (hot reload) and rebuilds the Rust app when its sources change.
run-dev:
	@$(NVM_USE) && pnpm dev

# The documentation site (docs/en/, built by VitePress), served with hot reload at
# http://localhost:5173.
docs-dev:
	$(NVM_USE) && pnpm docs:dev

## Build and run the builds targets

# What is built here is a local build, with its own icon and name (see src/shared/app-identity.ts).
# The CI calls the pnpm scripts, not these targets: it builds releases.
build-system-unpacked build-linux run-build-linux build-win run-build-win build-mac run-build-mac build-docs run-build-docs: export GREPO_BUILD := local

# The app's executable for the system running make, not an installable package:
# `src/backend/target/release/grepo` (`grepo.exe` on Windows), with the page's files embedded.
build-system-unpacked:
	$(NVM_USE) && pnpm build

# The Linux AppImage, `dist/Grepo-<version>.AppImage` (run-build-linux also launches it).
build-linux:
	$(NVM_USE) && pnpm build:linux

# Runs in its own session (setsid), with no terminal to outlive: closing the terminal leaves
# the app running.
run-build-linux: build-linux
	@setsid ./$(APPIMAGE_PATH) </dev/null >/dev/null 2>&1 &
	@echo "Grepo started from $(APPIMAGE_PATH): this terminal can be closed."

# The Windows x64 NSIS installer and portable executable, `dist/Grepo-Setup-<version>.exe` and
# `dist/Grepo-<version>-portable.exe`. Built on Windows (the CI uses a Windows runner): Tauri's NSIS
# installer can't be made from Linux without cross-compilation tools.
build-win:
	$(NVM_USE) && pnpm build:win

# Builds the Windows packages, then starts the portable executable. Only works on Windows (from a
# shell such as Git Bash), where `start` opens it detached from the terminal.
run-build-win:
	@if [ "$$OS" != "Windows_NT" ]; then echo "run-build-win only works on Windows."; exit 1; fi
	@$(MAKE) --no-print-directory build-win
	@cmd.exe //c start "" "$(subst /,\,$(PORTABLE_EXE_PATH))"
	@echo "Grepo started from $(PORTABLE_EXE_PATH): this terminal can be closed."

# The macOS disk images for Apple Silicon and Intel, `dist/Grepo-<version>-arm64.dmg` and
# `dist/Grepo-<version>-x64.dmg`. Only on macOS: they need its `codesign` and `hdiutil` tools. The CI
# builds them on a macOS runner.
build-mac:
	@if [ "$$(uname -s)" != "Darwin" ]; then echo "build-mac only works on macOS."; exit 1; fi
	$(NVM_USE) && pnpm build:mac

# Builds the disk images, then starts the app built for this Mac, detached from the terminal.
run-build-mac:
	@if [ "$$(uname -s)" != "Darwin" ]; then echo "run-build-mac only works on macOS."; exit 1; fi
	@$(MAKE) --no-print-directory build-mac
	@open "$(MAC_APP_PATH)"
	@echo "Grepo started from $(MAC_APP_PATH): this terminal can be closed."

# The documentation site, built into docs/.vitepress/dist (a dead link fails the build).
build-docs:
	$(NVM_USE) && pnpm docs:build

# Builds the documentation site, then serves the built one.
run-build-docs:
	$(NVM_USE) && pnpm docs:build && pnpm docs:preview
