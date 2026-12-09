#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(new URL("../package.json", import.meta.url)));
const packageJson = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const temp = mkdtempSync(join(tmpdir(), "wqf-package-"));

function run(command, args, options = {}) {
  execFileSync(command, args, { stdio: "inherit", ...options });
}

function output(command, args, options = {}) {
  return execFileSync(command, args, { encoding: "utf8", ...options });
}

try {
  run("npm", ["run", "build"], { cwd: root });

  const packed = JSON.parse(
    output("npm", ["pack", "--pack-destination", temp, "--json"], { cwd: root }),
  );
  // npm <= 11 returns an array; npm 12+ returns an object keyed by package name.
  const entry = Array.isArray(packed) ? packed[0] : Object.values(packed)[0];
  const filename = entry?.filename;
  if (filename === undefined) {
    throw new Error("npm pack did not report a tarball");
  }
  const tarball = join(temp, filename);

  const consumer = join(temp, "consumer");
  mkdirSync(consumer, { recursive: true });
  writeFileSync(
    join(consumer, "package.json"),
    JSON.stringify({ name: "wqf-consumer", private: true, type: "module" }, null, 2),
  );
  run("npm", ["install", "--no-audit", "--no-fund", tarball], { cwd: consumer });

  const bin = join(
    consumer,
    "node_modules",
    ".bin",
    process.platform === "win32" ? "wqf.cmd" : "wqf",
  );
  const shellOptions = process.platform === "win32" ? { shell: true } : {};

  const version = output(bin, ["--version"], shellOptions).trim();
  const expected = `wqf ${packageJson.version}`;
  if (version !== expected) {
    throw new Error(`Expected "${expected}", got "${version}"`);
  }

  // The embeddable library entries must resolve and expose their public API.
  writeFileSync(
    join(consumer, "library-check.mjs"),
    `import { existsSync } from "node:fs";
const [root, client, engine, schema] = await Promise.all([
  import("web-quiz-framework"),
  import("web-quiz-framework/client"),
  import("web-quiz-framework/engine"),
  import("web-quiz-framework/schema"),
]);
if (
  typeof root.useQuiz !== "function" ||
  typeof client.QuizProvider !== "function" ||
  typeof engine.gradeQuestion !== "function" ||
  typeof schema.QuizDocumentSchema?.parse !== "function"
) {
  throw new Error("library exports are incomplete");
}
if (!existsSync("node_modules/web-quiz-framework/lib/styles.css")) {
  throw new Error("styles.css was not shipped");
}
console.log("library exports ok");
`,
  );
  run(process.execPath, ["library-check.mjs"], { cwd: consumer });

  run(bin, ["init", "site"], { cwd: consumer, ...shellOptions });
  run(bin, ["build"], { cwd: join(consumer, "site"), ...shellOptions });
  if (!existsSync(join(consumer, "site", "dist", "index.html"))) {
    throw new Error("wqf build did not produce dist/index.html");
  }

  console.log(`Package smoke test passed (web-quiz-framework@${packageJson.version}).`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
