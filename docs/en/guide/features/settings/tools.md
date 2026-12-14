# Tools

**Settings → Tools** manages the tools the buttons of the Repos and the Pull Requests pages open a repository with. Each enabled tool has a button on every repository (and on the pull requests of a local repository), and an entry in the Repos page's action menu; the **All** action runs every enabled tool. The changes are saved by themselves, and the pages follow.

## Supported tools

**VS Code** is the only supported tool for now:

- **Enabled**: on by default; when disabled, its button and its menu entry are gone.
- **Open in a VS Code workspace:** (a selector): how the repositories are opened, with the `code` command (which must be in the `PATH`):
  - **Never**: each repository opens in a window of its own, with one command per repository.
  - **Only Multiple** (default): a repository (the button of a card or of a pull request) opens in a plain window, without a workspace; several selected repositories open together in one window, through a temporary workspace file.
  - **Always**: repositories open in a workspace, even a single one.

## Custom

Define your own tools. The form has:

- **Name**: shown when you hover its button and in the action menu; every tool has its own name.
- **Icon** (optional): an `https://…` image address or a local file (**Choose…** opens a file dialog). It is shown on the tool's button, on the repositories and on the pull requests. The image is shrunk (to 32 pixels high) and kept in Grepo's data folder: an address is downloaded once and never requested again when buttons are shown, and a local file is read again when it changes. A terminal icon is shown without an icon, or when the image can't be read (the address is tried again a few minutes later).
- **Command**: run through the shell (`sh -c`, or `cmd /C` on Windows) in the repository's folder, once per repository when several are selected. It can use the placeholders `{path}` (the repository's local path), `{name}` (its name) and `{org}` (its GitHub organization, empty without a remote). Each is replaced by its value, already quoted for the shell: don't put quotes around it. For example `zed {path}`, or `my-script {org} {name}`.

The list below the form shows the tools; each can be **edited** (the form is filled with it) or **deleted**.

![Settings → Tools: VS Code's settings, the form and the custom tools with their icons](../../images/settings-tools.png)

A command that can't start, or a tool deleted meanwhile, is reported under the buttons like any other failed action.
