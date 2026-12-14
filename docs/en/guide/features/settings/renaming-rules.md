# Renaming rules

**Settings → Renaming rules** has two sections, the naming rules and the branch rules, saved by themselves once valid. Search queries are regular expressions, case-insensitive; an invalid one is outlined in red and refused on save. The [tags rules](./tags.md) have a page of their own.

![Settings → Renaming rules: the regular expressions help (collapsed), the naming rules and the naming test field](../../images/settings-renaming-rules.png)

## Regular expressions

Every search query of the rules is a JavaScript regular expression, case-insensitive and matching anywhere in the text. A collapsible block at the top of the page, collapsed by default (click **Regular expressions** to open it), gives examples: `shop` (contains), `^shop` (starts with), `-web$` (ends with), `^(main|master)$` (exactly), and `^(?!(main|master)$)` (anything but): there is no `!` negation, use a negative lookahead.

![The regular expressions help, opened](../../images/settings-regex-help.png)

## Naming rules

They define the repository name displayed in the Repos page (the card's title). A naming rule is always applied to the repository's name (the folder name, never the org) and has no target selector. Each rule has a search query and a replacement, a **text** (`$1`… are the query's groups), a **Local Image** (a file chosen with Browse, or its path) or a **Remote Image** (its `https://` address); images are png, jpg, gif, webp or svg, up to 1 MB. Rules apply in order, each on the result of the previous one, then dashes and underscores separate the words and each starts with a capital letter. The "Try a repository name" field shows the result.

For the repository `shop-checkout-payment-pay-landingpage`:

| Rules                                    | Displayed name                             |
| ---------------------------------------- | ------------------------------------------ |
| none                                     | Shop Checkout Payment Pay Landingpage      |
| `checkout-payment` → text `Pay`          | Shop Pay Pay Landingpage                   |
| `^shop-` → image `shop_icon_100x100.png` | _(image)_ Checkout Payment Pay Landingpage |
| both of the above, in that order         | _(image)_ Pay Pay Landingpage              |

On the Repos page, the **displayed name** is the title of the card, and the folder name stays below it. With the two naming rules of the screenshot above (`shop-` → `Shop:` and `checkout-payment-pay-landingpage` → `checkout-pay`), `shop-checkout-payment-pay-landingpage` shows as **Shop: Checkout Pay**, while `shop-catalog-web` only gets its `shop-` replaced (**Shop: Catalog Web**). A repository no rule matches, like `platform-auth-service`, or `pricing_engine_api`, shows its folder name split into capitalized words.

![The Repos page: the cards' titles are the displayed names, with the folder names below](../../images/settings-renaming-rules-repos.png)

A remote image is downloaded once and kept on the computer: showing it again, even after a restart, asks nothing to the network. A PNG or JPEG is resized to 88 pixels high before it is kept, the most a card title shows on a high density screen (smaller ones aren't enlarged; GIF, WebP and SVG images are kept as downloaded). A changed image behind the same address is only downloaded again with the rule's **Reload** button; if that fails, the image downloaded before is kept. The download waits at most 5 seconds, and a failed one is tried again after 5 minutes. Importing settings that hold remote images downloads them from their addresses.

An image that can't be read or downloaded shows as a `?` in the title. The search matches the displayed name without its images.

## Branch rules

They customize the branch name the cards show (the **Branch** attribute), exactly as naming rules do for the repository name: search queries (regular expressions) applied in order, each replaced by a text, a local image or a remote image. Unlike names, the branch is otherwise shown as it is (no word splitting, no capital letters). The "Try a branch name" field shows the result.
