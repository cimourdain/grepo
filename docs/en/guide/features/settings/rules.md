# Rules

**Settings → Rules** has two sections, naming rules and tags rules, saved by themselves once valid. Search queries are regular expressions, case-insensitive; an invalid one is outlined in red and refused on save.

![Settings → Rules: naming rules, tags rules and the naming test field](../../images/settings-rules.png)

## Regular expressions

Every search query of the Rules section is a JavaScript regular expression, case-insensitive and matching anywhere in the text. An information block at the top of the section gives examples: `shop` (contains), `^shop` (starts with), `-web$` (ends with), `^(main|master)$` (exactly), and `^(?!(main|master)$)` (anything but): there is no `!` negation, use a negative lookahead.

## Naming rules

They define the repository name displayed in the Repos page (the card's title). A naming rule is always applied to the repository's name (the folder name, never the org) and has no target selector. Each rule has a search query and a replacement, a **text** (`$1`… are the query's groups), a **Local Image** (a file chosen with Browse, or its path) or a **Remote Image** (its `https://` address); images are png, jpg, gif, webp or svg, up to 1 MB. Rules apply in order, each on the result of the previous one, then dashes and underscores separate the words and each starts with a capital letter. The "Try a repository name" field shows the result.

For the repository `shop-checkout-payment-pay-landingpage`:

| Rules                                    | Displayed name                             |
| ---------------------------------------- | ------------------------------------------ |
| none                                     | Shop Checkout Payment Pay Landingpage      |
| `checkout-payment` → text `Pay`          | Shop Pay Pay Landingpage                   |
| `^shop-` → image `shop_icon_100x100.png` | _(image)_ Checkout Payment Pay Landingpage |
| both of the above, in that order         | _(image)_ Pay Pay Landingpage              |

A remote image is downloaded once and kept on the computer: showing it again, even after a restart, asks nothing to the network. A PNG or JPEG is resized to 88 pixels high before it is kept, the most a card title shows on a high density screen (smaller ones aren't enlarged; GIF, WebP and SVG images are kept as downloaded). A changed image behind the same address is only downloaded again with the rule's **Reload** button; if that fails, the image downloaded before is kept. The download waits at most 5 seconds, and a failed one is tried again after 5 minutes. Importing settings that hold remote images downloads them from their addresses.

An image that can't be read or downloaded shows as a `?` in the title. The search matches the displayed name without its images.

## Branch rules

They customize the branch name the cards show (the **Branch** attribute), exactly as naming rules do for the repository name: search queries (regular expressions) applied in order, each replaced by a text, a local image or a remote image. Unlike names, the branch is otherwise shown as it is (no word splitting, no capital letters). The "Try a branch name" field shows the result.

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
