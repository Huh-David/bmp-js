// `pnpm bench` compares this package with others: speed, correct colors, and memory for a tiny file
// that claims to be huge. Each library runs in a process of its own, one after the other.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { bomb, files } from "./files.mjs";
import { libraries } from "./libraries.mjs";

const BUDGET_MS = 400;

/** Best CPU time of as many calls as fit the budget; the first calls only warm up. */
function measure(run) {
  const end = performance.now() + BUDGET_MS;
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < 5 || performance.now() < end; i += 1) {
    const start = process.cpuUsage();
    run();
    const { user, system } = process.cpuUsage(start);
    best = Math.min(best, (user + system) / 1000);
  }
  return best;
}

/** What is wrong with a decoded picture, or undefined. */
function findMistake({ data, order }, { width, height, color, tolerance = 0 }) {
  const step = order.length;
  if (data.length !== width * height * step) return "wrong size";
  const offsets = [..."RGB"].map((channel) => order.indexOf(channel));
  if (offsets.includes(-1)) return "wrong channels";
  const alpha = order.indexOf("A");

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * step;
      const expected = color(x, y);
      if (offsets.some((offset, i) => Math.abs(data[at + offset] - expected[i]) > tolerance)) {
        return "wrong colors";
      }
    }
  }
  return alpha !== -1 && data[alpha] !== 255 ? "transparent" : undefined;
}

function toOrder({ width, height, color }, order) {
  const data = new Uint8Array(width * height * order.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [R, G, B] = color(x, y);
      const pixel = { R, G, B, A: 255 };
      data.set(
        [...order].map((channel) => pixel[channel]),
        (y * width + x) * order.length,
      );
    }
  }
  return { width, height, data };
}

async function runLibrary(name) {
  const library = await libraries[name]();
  const result = {};

  for (const [file, expected] of Object.entries(files)) {
    try {
      const mistake = findMistake(library.decode(expected.bytes), expected);
      const time = measure(() => library.decode(expected.bytes)).toFixed(1);
      result[file] = mistake ? `${time} (${mistake})` : time;
    } catch {
      result[file] = "error";
    }
  }

  if (library.encode) {
    const image = toOrder(files["24-bit"], library.encode.order);
    result["write 24-bit"] = measure(() => library.encode.run(image)).toFixed(1);
  } else {
    result["write 24-bit"] = "-";
  }

  const before = process.memoryUsage().arrayBuffers;
  let answer = "accepted";
  try {
    library.decode(bomb);
  } catch {
    answer = "rejected";
  }
  const megabytes = Math.round((process.memoryUsage().arrayBuffers - before) / 1e6);
  result["70-byte file"] = `${answer}, ${Math.max(0, megabytes)} MB`;

  return result;
}

const requested = process.argv[2];
if (requested) {
  console.log(JSON.stringify(await runLibrary(requested)));
} else {
  const script = fileURLToPath(import.meta.url);
  const columns = [...Object.keys(files), "write 24-bit", "70-byte file"];
  console.log(`CPU milliseconds for 1000 x 1000 pixels, Node.js ${process.version}\n`);
  console.log(`| | ${columns.join(" | ")} |`);
  console.log(`| --- ${"| --- ".repeat(columns.length)}|`);
  for (const name of Object.keys(libraries)) {
    const output = execFileSync(process.execPath, ["--no-warnings", script, name], {
      encoding: "utf8",
    });
    const result = JSON.parse(output.trim().split("\n").at(-1));
    console.log(`| ${name} | ${columns.map((column) => result[column]).join(" | ")} |`);
  }
}
