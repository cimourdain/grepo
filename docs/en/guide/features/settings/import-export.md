# Import/Export

**Settings → Import/Export** moves your configuration between computers or keeps a backup.

- **Export settings…** asks where to save, then writes a JSON file (named `grepo-settings-<date>-<time>.json` by default, for example `grepo-settings-20260131-090507.json`: the local date and time of the export, so successive exports don't overwrite each other) holding the **local repositories paths**, the **rules** (naming rules, tags rules and tag styles) and the **settings of the View tab** (the view styling configurations, with the default view, and the presets). It holds no secret: the GitHub token is never exported.
  The option **Include the settings based on local paths** (ticked by default) can be unticked to leave out what depends on the computer's own folders: the **local repositories paths** and the **tag rules tested on the local path**. Use it to share your rules and views with another computer. **Importing** such a file keeps that computer's own local repositories paths and its tag rules on the local path (they stay after the imported tag rules); the imported file's other settings replace the current ones.
  The option **Include the custom themes** (unticked by default) adds your [custom themes](./theme.md#custom-themes). **Importing** them **adds** them to yours: one whose name is already used gets a number suffix, such as `Mine (2)`.
- **Choose a file…** reads such a file and checks it, saying what it holds. Nothing changes until you click **Import and replace my settings**, because an import **replaces** the current paths, rules, views and presets. A file with an invalid part (a bad regular expression, a relative path, a duplicated view name…) or that isn't a Grepo file is refused whole, with the reason. The other tabs show the imported values right away.

![Settings → Import/Export](../../images/settings-import-export.png)
