# About

The **About** entry, after Settings in the sidebar, shows the application's name and version.

**Check for updates** asks GitHub whether a newer release exists. Grepo also checks by itself, when it starts and then every 12 hours (see [Settings → General](./settings.md#general)). While a newer release is known, an **update** tag follows **About** in the sidebar, and the page shows the release without asking again. When there is one:

- the **Linux AppImage** and the **Windows installed app** offer **Update and restart**: the release is downloaded, installed over the current version, and Grepo starts again. Your settings are kept. The AppImage must be in a folder you can write to;
- other builds (the **macOS app**, the Windows portable executable, a build from the sources) can't replace themselves: use **See the release** to download the new version.

Releases up to 0.2.0 have no such button: install the first release that has it by hand.

![The About page](../images/about.png)
