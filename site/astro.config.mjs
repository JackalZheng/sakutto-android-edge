import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";

// Astro's Vite environments otherwise discover a tsconfig from the enclosing
// repository. Pin this project's config so builds are self-contained.
const tsconfig = fileURLToPath(new URL("./tsconfig.json", import.meta.url));

const SITE_ORIGIN = "https://sakutto.jammaru.com";
// One static social card for every Starlight page in both locales.
const DOCS_OG_IMAGE = `${SITE_ORIGIN}/og-docs.png`;
const DOCS_OG_ALT = "Sakutto Docs";

export default defineConfig({
  site: SITE_ORIGIN,
  output: "static",
  trailingSlash: "always",
  build: { inlineStylesheets: "always" },
  devToolbar: { enabled: false },
  compressHTML: true,
  integrations: [
    starlight({
      title: { ja: "Sakutto Docs", en: "Sakutto Docs" },
      description:
        "Sakutto browser extension usage guide and npm SDK documentation.",
      head: [
        { tag: "meta", attrs: { property: "og:image", content: DOCS_OG_IMAGE } },
        { tag: "meta", attrs: { property: "og:image:width", content: "1200" } },
        { tag: "meta", attrs: { property: "og:image:height", content: "630" } },
        { tag: "meta", attrs: { property: "og:image:alt", content: DOCS_OG_ALT } },
        {
          tag: "meta",
          attrs: { name: "twitter:card", content: "summary_large_image" },
        },
        { tag: "meta", attrs: { name: "twitter:image", content: DOCS_OG_IMAGE } },
        { tag: "meta", attrs: { name: "twitter:image:alt", content: DOCS_OG_ALT } },
      ],
      defaultLocale: "root",
      locales: {
        root: { label: "日本語", lang: "ja" },
        en: { label: "English", lang: "en" },
      },
      logo: { src: "./src/assets/sakutto-icon.png", alt: "Sakutto" },
      favicon: "/icon-32.png",
      social: [
        { icon: "github", label: "GitHub", href: "https://github.com/jammaru/sakutto" },
        { icon: "discord", label: "Discord", href: "https://discord.gg/pdSRBaSr38" },
      ],
      editLink: {
        baseUrl: "https://github.com/jammaru/sakutto/edit/main/site/",
      },
      lastUpdated: true,
      pagination: true,
      credits: false,
      disable404Route: true,
      customCss: ["@fontsource-variable/outfit/wght.css", "./src/styles/starlight.css"],
      sidebar: [
        {
          label: "ガイド",
          translations: { en: "Guide" },
          items: ["docs"],
        },
        {
          label: "拡張機能",
          translations: { en: "Extension" },
          items: [
            "docs/extension",
            "docs/extension/setup",
            "docs/extension/usage",
          ],
        },
        {
          label: "npm SDK",
          translations: { en: "npm SDK" },
          items: ["docs/sdk", "docs/sdk/browser", "docs/sdk/node"],
        },
      ],
    }),
  ],
  vite: {
    plugins: [
      cloudflare(),
      {
        name: "sakutto-pin-tsconfig",
        configResolved(config) {
          config.tsconfig = tsconfig;
        },
      },
    ],
  },
});
