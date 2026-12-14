# Tags

**Settings → Tags** gives tags to repositories, saved by themselves once valid. Tags show on the cards of the Repos page and feed its Tags filter. Search queries are regular expressions, case-insensitive; an invalid one is outlined in red and refused on save. The naming and branch rules have a page of their own: [Renaming rules](./renaming-rules.md).

![Settings → Tags: the regular expressions help (collapsed) and the tags rules, with a tag style button on each tag](../../images/settings-tags.png)

## Regular expressions

Every search query of the rules is a JavaScript regular expression, case-insensitive and matching anywhere in the text. A collapsible block at the top of the page, collapsed by default (click **Regular expressions** to open it), gives examples: `shop` (contains), `^shop` (starts with), `-web$` (ends with), `^(main|master)$` (exactly), and `^(?!(main|master)$)` (anything but): there is no `!` negation, use a negative lookahead.

## Tags rules

Each rule has a search query, a **target** selector (what the query is tested on) and the tags, separated by commas, a match gives. The target is one of:

| Target          | The query is tested on                                                        |
| --------------- | ----------------------------------------------------------------------------- |
| Repo name       | The repository's folder name (default), for example `shop-checkout-web`.      |
| Org / repo name | The GitHub org and name, `example/shop-checkout-web`.                         |
| Org             | The GitHub org alone, `example`.                                              |
| Local path      | The repository's absolute local path, `/home/me/code/team/shop-checkout-web`. |
| Current branch  | The branch checked out, for example `feature/login` (empty when detached).    |

A repository without a GitHub remote has no org: `Org` is empty for it, and `Org / repo name` is its name alone. Every matching rule applies, so a repository can have tags from several rules. Tags show on the cards and feed the Tags filter.

### Tag styles

Each tag a rule gives shows, on the rule's line right after its tags field, a chip with a **Style** button (a brush). By default a tag's background color is worked out from its name (the same name always gives the same color), its text is made readable on it, and it has no border. The button opens a dialog with the tag as it will show and:

- **Background color**, **Text color** and **Border color**, each with a color picker (the border color is the text's until you choose one).
- **Border size**, from 0 (no border) to 5 pixels.
- **Reset**, which brings back the default style.

Every change applies at once and is saved with the rules; **Done** or Escape closes the dialog. What you don't choose stays automatic. A tag given by several rules has one style, shown on the repository cards and the pull requests. Colors chosen before tags had styles are kept as background colors.

![The style dialog of a tag](../../images/settings-tag-style.png)

Rules saved with the former "org/" checkbox keep their meaning (checked is `Org / repo name`).

### Tag rules tester

**Try the tag rules**, below the tag rules, takes a target and a value and shows the tags the rules with that target give it.

Rules apply when the repositories are read: no need to inspect the repositories again after changing them.
