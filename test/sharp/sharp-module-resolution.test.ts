import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { describe, expect, it } from "vitest";

import type { SharpModule } from "../../src/sharp/index";

const distSharpEsm = resolve(process.cwd(), "dist/sharp/index.js");
const distSharpCjs = resolve(process.cwd(), "dist/sharp/index.cjs");
const fixture = resolve(process.cwd(), "fixtures/bit24.bmp");

const require = createRequire(import.meta.url);
const hasSharp = (() => {
  try {
    require("sharp") as SharpModule;
    return true;
  } catch {
    return false;
  }
})();

/**
 * A directory that is guaranteed not to be the package root, so `sharp` cannot
 * be reached by walking up from the working directory. This is what makes the
 * test a regression test: the implicit resolution must key off the module's own
 * location, not `process.cwd()`.
 */
const foreignCwd = tmpdir();

function runInForeignCwd(script: string): string {
  return execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    cwd: foreignCwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

const esmScript = `
import { readFileSync } from "node:fs";
const mod = await import(${JSON.stringify(pathToFileURL(distSharpEsm).href)});
const buf = readFileSync(${JSON.stringify(fixture)});
const out = await mod.sharpFromBmp(buf).png().toBuffer();
console.log(out.length > 0 ? "OK" : "EMPTY");
`;

const cjsScript = `
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(${JSON.stringify(import.meta.url)});
const mod = require(${JSON.stringify(distSharpCjs)});
const buf = readFileSync(${JSON.stringify(fixture)});
const out = await mod.sharpFromBmp(buf).png().toBuffer();
console.log(out.length > 0 ? "OK" : "EMPTY");
`;

describe("optional sharp peer resolution", () => {
  it.skipIf(!hasSharp || !existsSync(distSharpEsm))(
    "resolves sharp from the ESM dist entry when the cwd is outside the package",
    () => {
      expect(runInForeignCwd(esmScript)).toBe("OK");
    },
  );

  it.skipIf(!hasSharp || !existsSync(distSharpCjs))(
    "resolves sharp from the CJS dist entry when the cwd is outside the package",
    () => {
      expect(runInForeignCwd(cjsScript)).toBe("OK");
    },
  );
});

describe("missing sharp", () => {
  // A copy of dist outside the repository has no node_modules above it, like an install without sharp.
  it.skipIf(!existsSync(distSharpEsm)).each([
    ["ESM", "index.js", "module"],
    ["CJS", "index.cjs", "commonjs"],
  ])("reports SharpModuleLoadError with the original cause from %s", (_format, entry, type) => {
    const dir = mkdtempSync(join(tmpdir(), "bmp-js-without-sharp-"));

    try {
      cpSync(resolve(process.cwd(), "dist"), join(dir, "dist"), { recursive: true });
      writeFileSync(join(dir, "package.json"), JSON.stringify({ type: "module" }));

      const file = join(dir, "dist/sharp", entry);
      const load =
        type === "module"
          ? `await import(${JSON.stringify(pathToFileURL(file).href)})`
          : `createRequire(import.meta.url)(${JSON.stringify(file)})`;
      const output = runInForeignCwd(`
        import { createRequire } from "node:module";
        import { readFileSync } from "node:fs";
        const mod = ${load};
        try {
          mod.sharpFromBmp(readFileSync(${JSON.stringify(fixture)}));
        } catch (error) {
          console.log(error instanceof mod.SharpModuleLoadError, error.name, error.cause?.code);
        }
      `);

      expect(output).toBe("true SharpModuleLoadError MODULE_NOT_FOUND");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
