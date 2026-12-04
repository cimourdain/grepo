# Grepo user guide

Grepo lists the git repositories of your workspace and opens them where you work.

## Installation

Download the file for your system from the assets of the [latest release](https://github.com/cimourdain/grepo/releases/latest) (earlier versions are in the [releases](https://github.com/cimourdain/grepo/releases)). Nothing is built on your computer. The files aren't signed with a developer certificate. Each system below has the steps to follow by hand, then a script doing them from a terminal.

### Linux

1. Ensure your folder for commands, for example `~/.local/bin`, is in your `PATH` (`echo $PATH` shows it; if it isn't there, add `export PATH="$HOME/.local/bin:$PATH"` to your shell's profile, such as `~/.bashrc` or `~/.zshrc`, and open a new terminal).
2. Create that folder if needed: `mkdir -p ~/.local/bin`. If it already holds a `grepo` that you want to replace, quit Grepo first.
3. Download `Grepo-<version>.AppImage` and save it in that folder as `grepo`: `mv Grepo-<version>.AppImage ~/.local/bin/grepo`.
4. Make it executable: `chmod +x ~/.local/bin/grepo`.
5. Run `grepo` in a terminal. From its first start, Grepo is also in your desktop's applications list, so you can start it from there.

::: details Linux install script

**Purpose**: Script to automatically install or update Grepo on Linux, then start it. It asks before overwriting an existing `grepo`.

**Pre-requisites**:

- `curl`
- `EXECUTABLES_PATH` is in your `PATH` (step 1; the script stops if it isn't)
- Grepo is not running

**Variables**:

- `EXECUTABLES_PATH`: folder where applications are installed on your system; it must belong to your `PATH` (default `~/.local/bin`).
- `GREPO_VERSION`: Grepo release to install, `latest` (default) or a version number such as `0.3.0`.

```sh
EXECUTABLES_PATH=~/.local/bin
GREPO_VERSION=latest
(
  set -e
  printf 'Checking that %s is in your PATH\n' "$EXECUTABLES_PATH"
  case ":$PATH:" in
    *":$EXECUTABLES_PATH:"*) ;;
    *)
      echo "$EXECUTABLES_PATH is not in your PATH: add it, then run these commands again." >&2
      exit 1
      ;;
  esac
  if [ -e "$EXECUTABLES_PATH/grepo" ]; then
    printf '%s already exists. Overwrite it? [y/N] ' "$EXECUTABLES_PATH/grepo"
    read -r answer
    case "$answer" in
      [yY] | [yY][eE][sS]) ;;
      *)
        printf 'Nothing was changed.\n'
        exit 1
        ;;
    esac
  fi
  printf 'Creating the folder %s\n' "$EXECUTABLES_PATH"
  mkdir -p "$EXECUTABLES_PATH"
  release=latest
  if [ "$GREPO_VERSION" != latest ]; then release="tags/grepo-v$GREPO_VERSION"; fi
  printf 'Looking for the release: %s\n' "$GREPO_VERSION"
  url=$(curl -fsSL "https://api.github.com/repos/cimourdain/grepo/releases/$release" |
    grep -o 'https://[^"]*/releases/download/[^"]*\.AppImage')
  printf 'Downloading %s to %s\n' "$url" "$EXECUTABLES_PATH/grepo"
  curl -fL -o "$EXECUTABLES_PATH/grepo" "$url"
  printf 'Making %s executable\n' "$EXECUTABLES_PATH/grepo"
  chmod +x "$EXECUTABLES_PATH/grepo"
  printf 'Starting Grepo\n'
  grepo
)
```

After installation with the above script, run Grepo as follows:

```sh
grepo
```

:::

To update by hand, quit Grepo, then run the install script again, or follow steps 3 and 4 with the newer file. Your settings, which live in `~/.config/grepo`, are kept.

### Windows

Choose the **portable** executable, which installs nothing, or the **installer**. Quit Grepo first if you are replacing a version.

#### Portable

1. Download `Grepo-<version>-portable.exe`.
2. Save it as `grepo.exe` in a folder of its own, for example `%LOCALAPPDATA%\grepo-portable`.
3. Run `grepo.exe`.

#### Installer

1. Download `Grepo-Setup-<version>.exe`.
2. Run it and choose the installation folder.
3. Start Grepo from the installer's last page, the Start menu or the desktop shortcut, then delete the downloaded installer.

The files aren't signed: Windows SmartScreen may warn about an unknown publisher. Choose **More info → Run anyway**.

::: details Windows install script (PowerShell)

**Purpose**: Script to automatically install or update Grepo on Windows, then start the portable executable or run the installer. It asks before overwriting an existing Grepo.

**Pre-requisites**:

- PowerShell
- Grepo is not running

**Variables**:

- `$InstallType`: `portable` (default) saves the portable executable as `grepo.exe` in `%LOCALAPPDATA%\grepo-portable`; `setup` saves the installer as `grepo-setup.exe` in your temporary folder, runs it, then deletes it.
- `$GrepoVersion`: Grepo release to install, `latest` (default) or a version number such as `0.3.0`.

```powershell
$InstallType = "portable"
$GrepoVersion = "latest"
& {
  $ErrorActionPreference = "Stop"
  if ($InstallType -notin "portable", "setup") {
    Write-Host "InstallType must be portable or setup."
    return
  }
  if ($InstallType -eq "portable") {
    $folder = "$env:LOCALAPPDATA\grepo-portable"
    $file = "$folder\grepo.exe"
    $pattern = "*-portable.exe"
    $existing = if (Test-Path $file) { $file }
  } else {
    $folder = $env:TEMP
    $file = "$folder\grepo-setup.exe"
    $pattern = "Grepo-Setup-*.exe"
    Write-Host "Looking for an installed Grepo"
    $uninstall = "Software\Microsoft\Windows\CurrentVersion\Uninstall\*"
    $installed = Get-ItemProperty "HKCU:\$uninstall", "HKLM:\$uninstall" -ErrorAction SilentlyContinue |
      Where-Object DisplayName -like "Grepo *" | Select-Object -First 1
    $existing = $installed.DisplayName
  }
  if ($existing) {
    $answer = Read-Host "$existing already exists. Overwrite it? [y/N]"
    if ($answer -notmatch "^(y|yes)$") {
      Write-Host "Nothing was changed."
      return
    }
  }
  $path = if ($GrepoVersion -eq "latest") { "latest" } else { "tags/grepo-v$GrepoVersion" }
  Write-Host "Looking for the release: $GrepoVersion"
  $release = Invoke-RestMethod "https://api.github.com/repos/cimourdain/grepo/releases/$path"
  $url = ($release.assets | Where-Object name -like $pattern).browser_download_url
  Write-Host "Creating the folder $folder"
  New-Item -ItemType Directory -Force $folder | Out-Null
  Write-Host "Downloading $url to $file"
  Invoke-WebRequest $url -OutFile $file
  if ($InstallType -eq "portable") {
    Write-Host "Starting Grepo"
    & $file
  } else {
    Write-Host "Running the installer: follow its steps"
    (Start-Process $file -PassThru).WaitForExit()
    Write-Host "Deleting the downloaded installer"
    Remove-Item $file
  }
}
```

After installation with the above script in `portable` mode, run Grepo from PowerShell as follows:

```powershell
& "$env:LOCALAPPDATA\grepo-portable\grepo.exe"
```

In `setup` mode, start Grepo from the Start menu or the desktop shortcut.

:::

To update, quit Grepo, then run the install script again or follow the steps above with the newer file. The installed version also updates from the [About page](./features.md#about).

Paths can be written in the Windows way (`C:\Sites\repos`, `C:/Sites/repos` or `\\server\share`) or the POSIX way. The Windows build hasn't been tested much yet: if something misbehaves there, please report it.

### macOS

1. Ensure your folder for commands, for example `~/.local/bin`, is in your `PATH` (`echo $PATH` shows it; if it isn't there, add `export PATH="$HOME/.local/bin:$PATH"` to `~/.zshrc` and open a new terminal).
2. Download the disk image of your processor: `Grepo-<version>-arm64.dmg` for Apple Silicon (M1 and later), `Grepo-<version>-x64.dmg` for Intel. **Apple menu → About This Mac** tells which one you have.
3. Quit Grepo if it is running. Open the disk image, drag **Grepo** to the **Applications** folder (replacing a former version), eject the disk image and delete it.
4. To start it from a terminal, create a `grepo` command in your folder for commands:

   ```sh
   mkdir -p ~/.local/bin
   printf '#!/bin/sh\nexec open "%s"\n' /Applications/Grepo.app > ~/.local/bin/grepo
   chmod +x ~/.local/bin/grepo
   ```

5. Run `grepo` in a terminal, or start **Grepo** from the **Applications** folder, Launchpad or Spotlight.

The app isn't notarized by Apple, so macOS may block its first start. Try to open it, then go to **System Settings → Privacy & Security** and choose **Open Anyway**. If macOS offers no such button, run `xattr -dr com.apple.quarantine /Applications/Grepo.app` in a terminal.

::: details macOS install script

**Purpose**: Script to automatically install or update Grepo on macOS, then start it. It installs the app and a `grepo` command starting it, and asks before overwriting each; answering no to either changes nothing.

**Pre-requisites**:

- `curl` and `hdiutil` (both come with macOS)
- `EXECUTABLES_PATH` is in your `PATH` (step 1; the script stops if it isn't)
- You can write to `APPLICATIONS_PATH`
- Grepo is not running

**Variables**:

- `EXECUTABLES_PATH`: folder of your commands, where `grepo` is created; it must belong to your `PATH` (default `~/.local/bin`).
- `APPLICATIONS_PATH`: folder where applications are installed on your system (default `/Applications`).
- `TMP_PATH`: folder the disk image is downloaded to, then deleted from (default `/tmp`).
- `GREPO_VERSION`: Grepo release to install, `latest` (default) or a version number such as `0.3.0`.

```sh
EXECUTABLES_PATH=~/.local/bin
APPLICATIONS_PATH=/Applications
TMP_PATH=/tmp
GREPO_VERSION=latest
(
  set -e
  printf 'Checking that %s is in your PATH\n' "$EXECUTABLES_PATH"
  case ":$PATH:" in
    *":$EXECUTABLES_PATH:"*) ;;
    *)
      echo "$EXECUTABLES_PATH is not in your PATH: add it, then run these commands again." >&2
      exit 1
      ;;
  esac
  for file in "$APPLICATIONS_PATH/Grepo.app" "$EXECUTABLES_PATH/grepo"; do
    if [ -e "$file" ]; then
      printf '%s already exists. Overwrite it? [y/N] ' "$file"
      read -r answer
      case "$answer" in
        [yY] | [yY][eE][sS]) ;;
        *)
          printf 'Nothing was changed.\n'
          exit 1
          ;;
      esac
    fi
  done
  printf 'Detecting your processor\n'
  arch=x64
  if [ "$(uname -m)" = arm64 ]; then arch=arm64; fi
  release=latest
  if [ "$GREPO_VERSION" != latest ]; then release="tags/grepo-v$GREPO_VERSION"; fi
  printf 'Looking for the release: %s\n' "$GREPO_VERSION"
  url=$(curl -fsSL "https://api.github.com/repos/cimourdain/grepo/releases/$release" |
    grep -o "https://[^\"]*/releases/download/[^\"]*-$arch\.dmg")
  printf 'Downloading %s to %s\n' "$url" "$TMP_PATH/grepo.dmg"
  mkdir -p "$TMP_PATH"
  curl -fL -o "$TMP_PATH/grepo.dmg" "$url"
  printf 'Opening the disk image\n'
  hdiutil attach -nobrowse -mountpoint "$TMP_PATH/grepo-disk" "$TMP_PATH/grepo.dmg"
  printf 'Removing the former version from %s, if any\n' "$APPLICATIONS_PATH"
  rm -rf "${APPLICATIONS_PATH:?}/Grepo.app"
  printf 'Copying Grepo to %s\n' "$APPLICATIONS_PATH"
  mkdir -p "$APPLICATIONS_PATH"
  cp -R "$TMP_PATH/grepo-disk/Grepo.app" "$APPLICATIONS_PATH/"
  printf 'Closing the disk image\n'
  hdiutil detach "$TMP_PATH/grepo-disk"
  printf 'Deleting the downloaded disk image\n'
  rm "$TMP_PATH/grepo.dmg"
  printf 'Creating the folder %s\n' "$EXECUTABLES_PATH"
  mkdir -p "$EXECUTABLES_PATH"
  printf 'Creating the grepo command in %s\n' "$EXECUTABLES_PATH"
  printf '#!/bin/sh\nexec open "%s"\n' "$APPLICATIONS_PATH/Grepo.app" > "$EXECUTABLES_PATH/grepo"
  printf 'Making %s executable\n' "$EXECUTABLES_PATH/grepo"
  chmod +x "$EXECUTABLES_PATH/grepo"
  printf 'Starting Grepo\n'
  grepo
)
```

After installation with the above script, run Grepo as follows:

```sh
grepo
```

:::

To update, quit Grepo, then run the install script again, or follow steps 2 and 3 with the newer disk image. Your settings live in `~/Library/Application Support/grepo`: wherever this guide says `~/.config/grepo`, read that folder.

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
