/**
 * VitePress configuration of the documentation site, generated from the Markdown files of
 * `docs/en/`: its menu, and heading anchors built like GitHub's, so the pages' links to their own
 * headings work on both. Its name and favicon are the app's: those of a development run when
 * served by `docs:dev`, of a local build when built with `GREPO_BUILD=local` (`task build-docs`).
 * Published on GitHub Pages under `/<repository>/`: the workflow
 * (`.github/workflows/docs.yml`) sets `DOCS_BASE` to that; locally the site is served from `/`.
 *
 * Used by the `docs:dev`, `docs:build` and `docs:preview` scripts (`task docs-dev`, `task build-docs`, `task run-build-docs`).
 */
import { readFileSync } from "node:fs";
import type { ConfigEnv } from "vite";
import { defineConfig, type UserConfig } from "vitepress";
import {
  appDisplayName,
  appIconName,
  type AppFlavor,
} from "../../frontend/src/shared/app-identity";

/**
 * Builds a heading's anchor as GitHub does: lower case, punctuation removed, each space a hyphen.
 *
 * @param heading - the heading's text.
 * @returns its anchor.
 * @example
 * githubAnchor('Org and tags filters') // 'org-and-tags-filters'
 */
function githubAnchor(heading: string): string {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}\p{Mark} _-]/gu, "")
    .replace(/ /g, "-");
}

/**
 * Inlines an app icon as a data URI: `resources/` keeps the only copy, and the link needs no `base`.
 *
 * @param flavor - which app's icon.
 * @returns the favicon's address.
 */
function faviconOf(flavor: AppFlavor): string {
  const file = new URL(
    `../../resources/${appIconName(flavor)}.svg`,
    import.meta.url,
  );
  return `data:image/svg+xml,${encodeURIComponent(readFileSync(file, "utf8"))}`;
}

export default ({ command, mode }: ConfigEnv): UserConfig => {
  const dev = command === "serve" && mode === "development";
  const built: AppFlavor =
    process.env["GREPO_BUILD"] === "local" ? "local" : "release";
  const flavor: AppFlavor = dev ? "dev" : built;
  const title = appDisplayName(flavor);
  return defineConfig({
    title,
    // The home page's heading is in its frontmatter.
    transformPageData: ({ frontmatter }) => {
      if (frontmatter["hero"]) frontmatter["hero"].name = title;
    },
    description:
      "Browse, filter and open the local repositories of a workspace.",
    srcDir: "en",
    base: process.env.DOCS_BASE ?? "/",
    cleanUrls: true,
    head: [
      [
        "link",
        {
          rel: "icon",
          type: "image/svg+xml",
          href: faviconOf(flavor),
        },
      ],
    ],
    markdown: {
      anchor: { slugify: githubAnchor },
    },
    themeConfig: {
      nav: [
        { text: "Guide", link: "/guide/install", activeMatch: "/guide/" },
        {
          text: "Contributing",
          link: "/contributing/",
          activeMatch: "/contributing/",
        },
      ],
      socialLinks: [
        { icon: "github", link: "https://github.com/cimourdain/grepo" },
      ],
      sidebar: {
        "/guide/": [
          {
            text: "Guide",
            base: "/guide/",
            collapsed: false,
            items: [
              { text: "Installation", link: "install" },
              { text: "Usage", link: "usage" },
            ],
          },
          {
            text: "Features",
            base: "/guide/features/",
            collapsed: false,
            items: [
              { text: "Repositories", link: "repositories" },
              { text: "Pull Requests", link: "pull-requests" },
              {
                text: "Settings",
                link: "settings/",
                base: "/guide/features/settings/",
                collapsed: true,
                items: [
                  { text: "General", link: "general" },
                  { text: "Git", link: "git" },
                  { text: "Tools", link: "tools" },
                  { text: "Rules", link: "rules" },
                  { text: "View", link: "view" },
                  { text: "Theme", link: "theme" },
                  { text: "Updates", link: "updates" },
                  { text: "Import/Export", link: "import-export" },
                ],
              },
              { text: "About", link: "about" },
            ],
          },
        ],
        "/contributing/": [
          {
            text: "Contributing",
            base: "/contributing/",
            collapsed: false,
            items: [
              { text: "Introduction", link: "index" },
              { text: "Local usage", link: "local-usage" },
              { text: "Code patterns", link: "code-patterns" },
              { text: "Development workflow", link: "dev-workflow" },
              { text: "Architecture", link: "architecture" },
              { text: "Themes", link: "theme" },
              { text: "Roadmap", link: "roadmap" },
            ],
          },
        ],
      },
      outline: { level: [2, 3] },
      search: { provider: "local" },
    },
  });
};
