# Updates

**Settings → Updates** is where Grepo finds and installs its new releases. When a newer release is known, an **update** tag follows **Updates** in the Settings submenu (and **Settings** itself while the submenu is folded).

## Automatic check

**Check for new releases every (hours)** sets how often Grepo asks GitHub for a new release in the background: 12 by default, from 1 to 168; empty means never. It also checks when it starts. The change is saved by itself once valid.

## New release

**Check for updates** asks GitHub whether a newer release exists, and shows the answer. A release counts once all the files for your system are attached to it, so one still being built isn't offered yet. A release a background check already found shows without asking again.

When there is a newer release:

- **See the release** opens its page on GitHub.
- **Fetch the changelog** lists the notes of every release from your version to the latest one, the most recent first, to read what changes before updating.
- **Update and restart** (in the release builds) downloads the new version, shows the progress, installs it and restarts Grepo. The package is signed by the project: Grepo checks the signature with the public key it ships with, and installs nothing else. Your settings are kept.

**Update and restart** is only there when Grepo can replace itself: a release build, and, on Linux, one run from the **AppImage** (the other packages, a local or a development build are updated by hand: download the new version from the release page, see the [install guide](../../install.md)). On macOS the app isn't notarized, so the first start after an update may ask for the usual confirmation.

![Settings → Updates: a newer release is known, with its changelog and the update button](../../images/settings-updates.png)
