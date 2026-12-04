# Grepo user guide

Grepo lists the git repositories of your workspace and opens them where you work.

## Installation

Download the installer for your system from the assets of the [latest release](https://github.com/cimourdain/grepo/releases/latest). Nothing is built on your computer. The files aren't signed with a developer certificate.

### Linux

1. Download `Grepo-<version>.AppImage` from the latest release.
2. Make it executable: `chmod +x Grepo-<version>.AppImage`.
3. Rename it and move it to your applications folder, for example `~/.local/bin`: `mkdir -p ~/.local/bin && mv Grepo-<version>.AppImage ~/.local/bin/grepo`.
4. Ensure that folder is in your `PATH` (`echo $PATH` shows it; if it isn't there, add `export PATH="$HOME/.local/bin:$PATH"` to your shell's profile, such as `~/.bashrc` or `~/.zshrc`, and open a new terminal).
5. Run `grepo` in a terminal. From its first start, Grepo is also in your desktop's applications list, so you can start it from there.

To update by hand, replace `~/.local/bin/grepo` with the newer file, made executable. Your settings, which live in `~/.config/grepo`, are kept.

### Windows

1. Download from the latest release the installer, `Grepo-Setup-<version>.exe`, or the portable executable, `Grepo-<version>-portable.exe`.
2. **Installer**: run `Grepo-Setup-<version>.exe`, choose the installation folder, then start Grepo from the Start menu or the desktop shortcut. **Portable**: run `Grepo-<version>-portable.exe` directly, nothing is installed.
3. The files aren't signed: Windows SmartScreen may warn about an unknown publisher. Choose **More info → Run anyway**.

Paths can be written in the Windows way (`C:\Sites\repos`, `C:/Sites/repos` or `\\server\share`) or the POSIX way. The Windows build hasn't been tested much yet: if something misbehaves there, please report it.

### macOS

1. Download from the latest release the disk image of your processor: `Grepo-<version>-arm64.dmg` for Apple Silicon (M1 and later), `Grepo-<version>-x64.dmg` for Intel. **Apple menu → About This Mac** tells which one you have.
2. Open the disk image and drag **Grepo** to the **Applications** folder.
3. The app isn't notarized by Apple, so macOS blocks its first start. Try to open it, then go to **System Settings → Privacy & Security** and choose **Open Anyway**. If macOS offers no such button, run `xattr -dr com.apple.quarantine /Applications/Grepo.app` in a terminal.
4. To also start it from a terminal, create a `grepo` command in your applications folder for commands, for example `~/.local/bin`:

   ```sh
   mkdir -p ~/.local/bin
   printf '#!/bin/sh\nexec open -a Grepo\n' > ~/.local/bin/grepo
   chmod +x ~/.local/bin/grepo
   ```

5. Ensure that folder is in your `PATH` (`echo $PATH` shows it; if it isn't there, add `export PATH="$HOME/.local/bin:$PATH"` to `~/.zshrc` and open a new terminal).
6. Run `grepo` in a terminal, or start **Grepo** from the **Applications** folder, Launchpad or Spotlight.

To update, replace the app in **Applications**. Your settings live in `~/Library/Application Support/grepo`: wherever this guide says `~/.config/grepo`, read that folder.

The macOS build hasn't been tested much yet: if something misbehaves there, please report it.

To build Grepo from its source code instead, see [Local usage](../contributing/local-usage.md).

### What Grepo needs on the computer

- **git**, to clone repositories from the Github tab, with an SSH key GitHub knows (cloning goes through SSH).
- The **`code` command** of VS Code in the `PATH`, for the VSCode action.
- A web browser, for the Github and Circleci actions.

### Coming from Gaviv

Grepo was named Gaviv before. At its first start, Grepo copies your former configuration (`~/.config/gaviv`: settings, presets, rules, views and the saved GitHub inspections) to `~/.config/grepo`, once, and leaves the former folder untouched. Your GitHub token isn't copied (it is encrypted with a keyring entry named after the app): log in again in the Github tab.

## First start

1. Open **Settings → General**.
2. Check the **Local repositories paths** (default `${HOME}`, your home folder: with no configuration yet, everything under it, up to three folders deep, is inspected. Narrow it to the folder holding your repositories to make the inspection faster). You can add several folders with **Add a path**; all are inspected together. Grepo looks for repositories up to three folders below it, so repositories grouped by team (`code/team/<repository>`) are found. `~`, `$HOME` and `${HOME}` are understood.
3. Click **Refresh** (under the paths). Run it again whenever you clone or remove a repository.

   ![Settings → General: the local repositories paths and the configuration path](./images/settings-general.png)

4. Open **Repos**.

Under **Updates**, **Check for new releases every (hours)** sets how often Grepo asks GitHub for a new release in the background (default 12, from 1 to 168; empty: never). It also checks when it starts.

The **Local configuration path** (default `${HOME}/.config/grepo`) is where Grepo saves `settings.json`, `repositories.json`, `presets.json` and `github-auth.json`. Choosing another folder copies the existing files there (without overwriting files it already holds). The choice itself is remembered in `location.json` of the default folder.

Settings has no Save button: each form saves **by itself**, a moment after you stop typing, once what you typed is valid. A line under the form says "Saved.", or "Not saved yet: …" with the reason when an input is invalid (nothing is saved until it is fixed). The configuration path is the one exception to the pause: it is saved when you leave its field or press Enter, because saving moves the configuration to the new folder.

## What next

The pages and features are described in [Grepo features](./features.md): the Repos page (search, filters, views, actions, presets), the About page, the Settings tabs, the GitHub organizations, teams and repositories, the import and export, the views and the rules.
