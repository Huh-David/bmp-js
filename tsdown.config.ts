import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts", "src/sharp/index.ts"],
  tsconfig: "tsconfig.build.json",
  format: ["esm", "cjs"],
  dts: true,
  sourcemap: true,
  target: "node22",
  platform: "node",
  // Published paths are index.js and index.cjs, not index.mjs.
  fixedExtension: false,
  // Off because shims would put `node:url` imports into code the browser-safe main entry loads.
  // The sharp entry finds its own location instead, see `resolveRequireBase` in src/sharp/index.ts.
  shims: false,
});
