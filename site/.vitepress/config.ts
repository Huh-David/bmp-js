import { defineConfig } from "vitepress";

import { albumDark, albumLight } from "./code-themes";

const base = process.env.GITHUB_ACTIONS === "true" ? "/bmp-js/" : "/";
const repository = "https://github.com/Huh-David/bmp-js";

export default defineConfig({
  lang: "en",
  title: "@huh-david/bmp-js",
  description: "Read and write BMP files in JavaScript and TypeScript, without dependencies.",
  base,
  head: [["link", { rel: "icon", type: "image/svg+xml", href: `${base}favicon.svg` }]],
  cleanUrls: true,
  lastUpdated: true,
  markdown: { theme: { light: albumLight, dark: albumDark } },
  themeConfig: {
    siteTitle: "bmp-js",
    nav: [
      { text: "Docs", link: "/quickstart", activeMatch: "^/(?!benchmark|$)" },
      { text: "Benchmark", link: "/benchmark" },
      { text: "GitHub", link: repository },
    ],
    sidebar: [
      {
        text: "Guide",
        items: [
          { text: "Quickstart", link: "/quickstart" },
          { text: "Decode", link: "/decode" },
          { text: "Encode", link: "/encode" },
          { text: "Use with sharp", link: "/sharp" },
          { text: "Move from bmp-js", link: "/migration" },
        ],
      },
      {
        text: "Reference",
        items: [
          { text: "API", link: "/api" },
          { text: "Formats", link: "/compatibility" },
          { text: "Benchmark", link: "/benchmark" },
          { text: "Contributing", link: "/contributing" },
        ],
      },
    ],
    search: { provider: "local" },
    editLink: { pattern: `${repository}/edit/master/site/:path`, text: "Edit this page" },
  },
});
