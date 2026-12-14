# Changelog

## [1.1.0](https://github.com/cimourdain/grepo/compare/grepo-v1.0.0...grepo-v1.1.0) (2026-12-14)


### :rocket: Features

* let a git profile leave its personal repositories out of the scope ([2c6505f](https://github.com/cimourdain/grepo/commit/2c6505f2f558e005cc501efca491d0c5f386296e))
* move the updates to Settings → Updates, with the changelog of the new release ([4fe7039](https://github.com/cimourdain/grepo/commit/4fe703977094a3fbcc34c035963e37e42da96615))
* publish the Linux and Windows update manifests, and offer only complete releases ([c1a23df](https://github.com/cimourdain/grepo/commit/c1a23dfe11fcf027b8a9f37af2a6a45c0888442e))
* put the custom tool form's fields and button on one line ([ed962bf](https://github.com/cimourdain/grepo/commit/ed962bf5f95d89fcd478bbfd7e50bdb631465fee))
* rename the Rename rules settings page to Renaming rules ([9f5ef11](https://github.com/cimourdain/grepo/commit/9f5ef11d68288660322220c9a7fe9b5f66fc3f88))
* split the Rules settings into Rename rules and Tags, with a collapsed regular expressions help ([6479418](https://github.com/cimourdain/grepo/commit/6479418adbdc72e7ca73c22594fd30b0dd87b1b9))


### :bug: Bug Fixes

* build the docs site as a release, with the production icon ([94afd75](https://github.com/cimourdain/grepo/commit/94afd758dfa6377cd2a64c858eb21359b0d67377))
* bundle the media framework in the AppImage ([3370b71](https://github.com/cimourdain/grepo/commit/3370b713d7ac2d476cd9f4b9b91cc7ad678d830b))
* install the AppImage and disk image the scripts find once, not twice ([2044edc](https://github.com/cimourdain/grepo/commit/2044edc92ac5ccb597548833ec1ac9c5e0267a50))
* make the Settings entry of the docs sidebar only fold its pages ([262fa94](https://github.com/cimourdain/grepo/commit/262fa9402d8b97ecb4aedc3ec506971dd20d6004))
* open links and start tools without the AppImage's environment ([942d466](https://github.com/cimourdain/grepo/commit/942d466cf7b0929736f489ea84b103345e0d4678))


### :memo: Documentation

* document the personal repositories choice of a git profile ([5eaf243](https://github.com/cimourdain/grepo/commit/5eaf243f0f794f62127506afc73bff4df9e30382))
* enlarge an image full-screen on click, and refresh the tools screenshot ([174a714](https://github.com/cimourdain/grepo/commit/174a7141ba2f537317ae794f2898c73c7bde1343))
* rename the Rename rules page to Renaming rules, refresh the screenshots ([28a8d54](https://github.com/cimourdain/grepo/commit/28a8d5490ee62fdb2341639d94e6f46b55e54249))
* show how custom tools appear on the Repos page ([2a3e75c](https://github.com/cimourdain/grepo/commit/2a3e75c28f0509a73dff98113f9d64e4bb882b46))
* show renamed repositories on the Repos page in the Rename rules page ([c6163e9](https://github.com/cimourdain/grepo/commit/c6163e91c7abae2b158b52b823b69baf9bddb697))
* split the rules settings page into Rename rules and Tags ([bb35ae5](https://github.com/cimourdain/grepo/commit/bb35ae54cfcfb14ee8487b6fcf086cb686f7971f))
* split the settings guide into pages and show several git profiles ([3e6fef6](https://github.com/cimourdain/grepo/commit/3e6fef67af046af74b6036ddaf7cbc912b5609b7))

## [1.0.0](https://github.com/cimourdain/grepo/compare/grepo-v0.5.0...grepo-v1.0.0) (2026-12-11)


### ⚠ BREAKING CHANGES

* the app no longer updates itself (Tauri's updater needs a signing key); it only reports new releases. A GitHub token saved by the Electron version can't be read: log in again.

### :rocket: Features

* git profiles (GitHub, GitLab, Gitea) in Settings → Git, and per-profile pull requests ([e636823](https://github.com/cimourdain/grepo/commit/e636823f5984bc886321d70bed603260600f1750))
* label the VS Code workspace selector of the tools settings ([7179ae4](https://github.com/cimourdain/grepo/commit/7179ae40e35d22e3e49a02442853e69ccf8b90f9))
* manage the tools of the repositories in Settings → Tools ([4ff51dd](https://github.com/cimourdain/grepo/commit/4ff51dda0416c462a7fa0808a7c54e7ac4296b9d))
* open a repository on its git provider (GitHub, GitLab, Gitea…) ([3734ab3](https://github.com/cimourdain/grepo/commit/3734ab303cb29ed13803e2844fba5f4df98ee432))
* replace Electron with Tauri ([e7e2fa2](https://github.com/cimourdain/grepo/commit/e7e2fa200edd86df1cdf1586148a2ba12d9ba508))
* restore the in-app update with Tauri's signed updater ([da959e8](https://github.com/cimourdain/grepo/commit/da959e8e217e8e8c6bc20b0b2530986990d708f8))
* shrink and keep the custom tools' icons ([07f3a51](https://github.com/cimourdain/grepo/commit/07f3a5157e994601b70995ff97c4dc75c99dd368))
* turn the Settings tabs into a foldable submenu of the sidebar ([7e93777](https://github.com/cimourdain/grepo/commit/7e93777c943cb0e7e906acb8ff9f35b8a530a5dd))


### :bug: Bug Fixes

* move the window from the title bar the page draws ([e33d5b7](https://github.com/cimourdain/grepo/commit/e33d5b70dd631e3cd1d16c3510553c48fed1432a))
* send a User-Agent when downloading images ([2caf61b](https://github.com/cimourdain/grepo/commit/2caf61bfa34401c3784e9b7241cd5719b2791b50))


### :recycle: Refactoring

* split the repository into frontend, backend and docs, run by Task ([90aedad](https://github.com/cimourdain/grepo/commit/90aedad12980fdd02bfdc3a9937bce8649fb21ae))


### :memo: Documentation

* add the icon, the tool badges and a TLDR to the README ([04c5be4](https://github.com/cimourdain/grepo/commit/04c5be4d8e47c3e26b596ee4ad0c926adef76b0a))
* describe the path filter and the apt cache of the CI ([ec63bef](https://github.com/cimourdain/grepo/commit/ec63bef308fabf5dabb8ac0276211b399e0631ee))
* show the update button on the About screenshot ([add4d48](https://github.com/cimourdain/grepo/commit/add4d481124d6f8743921de1663d453ab2658fb2))
* update the screenshots, pages and roadmap for the submenu, tools and git profiles ([271b1be](https://github.com/cimourdain/grepo/commit/271b1be65162283c293cc2f62bf03bead39678f7))


### :construction_worker: CI

* build only the executable on Linux pull requests and build on main only for releases ([b940a83](https://github.com/cimourdain/grepo/commit/b940a83e282f5d54f17a7b156505ed542598e9e5))
* speed up the checks and build the packages on pull requests ([f0e647d](https://github.com/cimourdain/grepo/commit/f0e647d7c07f5bdc495715d29f608df6d7e13c09))
* warm the caches of main with a weekly run ([dc2f4e1](https://github.com/cimourdain/grepo/commit/dc2f4e18a902a9b8311b43331265f82ab78712e4))

## [0.5.0](https://github.com/cimourdain/grepo/compare/grepo-v0.4.0...grepo-v0.5.0) (2026-12-04)


### :rocket: Features

* **repos:** find the repositories referred to in a pasted text ([8cab44f](https://github.com/cimourdain/grepo/commit/8cab44f500aaa17cbeb378d7f04d394267bda464))


### :recycle: Refactoring

* remove the migration of the Gaviv configuration ([00afa62](https://github.com/cimourdain/grepo/commit/00afa62fd1bdc4b963c7569eaee7aa55d0b612bd))


### :memo: Documentation

* split the features into a group of pages ([773c96b](https://github.com/cimourdain/grepo/commit/773c96b9389f0adeac04e1bd9e525e89402a5a3d))
* split the install guide from a new Usage page ([c16c468](https://github.com/cimourdain/grepo/commit/c16c4683ab727286389df132579a8461b0a41755))


### :construction_worker: CI

* link the documentation from the release notes ([ee4c293](https://github.com/cimourdain/grepo/commit/ee4c293d01d3842d0f5fe084df7f613461076d1f))

## [0.4.0](https://github.com/cimourdain/grepo/compare/grepo-v0.3.0...grepo-v0.4.0) (2026-12-04)


### :rocket: Features

* **rules:** replace names with images from the web ([a44688e](https://github.com/cimourdain/grepo/commit/a44688e84f7f70d6e86f08e03444de6e26a979fe))
* **rules:** style tags with their colors and border ([d51fac5](https://github.com/cimourdain/grepo/commit/d51fac54e2f7019c18631d8a2c799b73915be15d))
* tell local builds and development runs apart from releases ([a51c727](https://github.com/cimourdain/grepo/commit/a51c72765312e81a81886c56b4493bf0a1c3eb09))
* **theme:** create custom themes, previewed on mock pages of the app ([d8bf19b](https://github.com/cimourdain/grepo/commit/d8bf19bd0f1463912994dec2d7b79af58d84bcb5))


### :memo: Documentation

* add install scripts for each system to the guide ([d30ae9f](https://github.com/cimourdain/grepo/commit/d30ae9f4c71387d9d133dc803a552e01d9778d86))
* explain how to start Grepo from a terminal on Linux and macOS ([4bdb749](https://github.com/cimourdain/grepo/commit/4bdb7496732cca02634421c91e055ecb5d07e1e5))
* link to the GitHub repository from the top menu ([0760612](https://github.com/cimourdain/grepo/commit/076061288cc5770c12202eba765990fb050e840a))
* require theme previews and variables to follow UI changes ([8ac432d](https://github.com/cimourdain/grepo/commit/8ac432da13b06011e32cd4448d3294fefe6b24d8))


### :construction_worker: CI

* build the packages after a merge only for releases ([105eb2a](https://github.com/cimourdain/grepo/commit/105eb2af5f3f9ab5914a464680f5e3ffb3a4ba58))

## [0.3.0](https://github.com/cimourdain/grepo/compare/grepo-v0.2.0...grepo-v0.3.0) (2026-12-03)


### :rocket: Features

* add a Github → Pull Requests page ([b0b2cb8](https://github.com/cimourdain/grepo/commit/b0b2cb81044388e64b889c1f913dabe62d7da350))
* add a macOS build ([8574ba1](https://github.com/cimourdain/grepo/commit/8574ba1825b546a3bcea79a1af14bec1a976a171))
* background pull requests fetch, sorting and filters on the Repos page ([83b81c9](https://github.com/cimourdain/grepo/commit/83b81c9be62f001c9cab3912e15a76960ebefaf0))
* check for new releases and update from the About page ([51d0fef](https://github.com/cimourdain/grepo/commit/51d0fef791dd73dd885cc4db0ae50b01c7b067a9))
* check for new releases in the background and tag About ([288b350](https://github.com/cimourdain/grepo/commit/288b3505714c8f6694d015899b06db5cbe9c3143))
* regex help, inline tag colors and a tester in the Rules tab ([2463831](https://github.com/cimourdain/grepo/commit/2463831b205875dd6a4999add6b007836fec39a2))
* show the current branch in the repositories view ([5b42f61](https://github.com/cimourdain/grepo/commit/5b42f618c5a8bea47ac4c11b5ed8ad2024b6f589))


### :memo: Documentation

* add screenshots, roadmap and homepage hero, rename make targets ([6ac11b2](https://github.com/cimourdain/grepo/commit/6ac11b2c11936dd55aa5cefc2509bcbe1bfe61cc))
* merge the GitHub settings sections of the features guide. ([83b81c9](https://github.com/cimourdain/grepo/commit/83b81c9be62f001c9cab3912e15a76960ebefaf0))

## [0.2.0](https://github.com/cimourdain/grepo/compare/grepo-v0.1.0...grepo-v0.2.0) (2026-11-27)


### :rocket: Features

* init repo ([6d93a28](https://github.com/cimourdain/grepo/commit/6d93a28d35dd93b5a304fc314f98d370e78eb84c))


### :bug: Bug Fixes

* gh page doc publish ([c7200f3](https://github.com/cimourdain/grepo/commit/c7200f3f6b4c2b4092d097f80aca8acdfa0d72c2))


### :memo: Documentation

* link to doc page ([6b93aab](https://github.com/cimourdain/grepo/commit/6b93aaba6b5a835f15ca0cb3f6596f582272d3a3))
