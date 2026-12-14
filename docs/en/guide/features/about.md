# About

The **About** entry, after Settings in the sidebar, shows the application's name and version.

**Check for updates** asks GitHub whether a newer release exists. A release counts once all the files for your system are attached to it, so one still being built isn't offered yet. Grepo also checks by itself, when it starts and then every 12 hours (see [Settings → General](./settings.md#general)). While a newer release is known, an **update** tag follows **About** in the sidebar, and the page shows the release without asking again. When there is one, **See the release** opens the release page, and **Update and restart** (in the release builds) downloads the new version, shows the progress, installs it and restarts Grepo. The package is signed by the project: Grepo checks the signature with the public key it ships with, and installs nothing else. Your settings are kept.

**Update and restart** is only there when Grepo can replace itself: a release build, and, on Linux, one run from the **AppImage** (the other packages, a local or a development build are updated by hand: download the new version from the release page, see the [install guide](../install.md)). On macOS the app isn't notarized, so the first start after an update may ask for the usual confirmation.

![The About page: a newer release is known, with the update button and the release link](../images/about.png)
