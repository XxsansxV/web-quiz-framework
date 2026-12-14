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
  typeof schema.validateQuiz !== "function"
) {
  throw new Error("library exports are incomplete");
}
// Zod stays internal: no schema objects in the public entry points.
if ("QuizDocumentSchema" in schema || "QUESTION_GRADERS" in engine || "CatalogApp" in root) {
  throw new Error("internal exports leaked into the package");
}
const checked = schema.validateQuiz({ schemaVersion: "1.0", id: "x", title: "X", questions: [] });
if (checked.ok || checked.issues[0]?.code !== "E_TOO_SMALL") {
  throw new Error(\`validateQuiz returned \${JSON.stringify(checked)}\`);
}
if (!existsSync("node_modules/web-quiz-framework/lib/styles.css")) {
  throw new Error("styles.css was not shipped");
}
console.log("library exports ok");
`,
  );
  run(process.execPath, ["library-check.mjs"], { cwd: consumer });

  // Mount the embed API (QuizProvider + QuestionView) from the packed tarball.
  run("npm", ["install", "--no-audit", "--no-fund", "--no-save", "preact-render-to-string"], {
    cwd: consumer,
  });
  writeFileSync(
    join(consumer, "embed-check.mjs"),
    `import { h } from "preact";
import { render } from "preact-render-to-string";
import {
  createMessages,
  MessagesProvider,
  QuestionView,
  QuizProvider,
  useQuizContext,
} from "web-quiz-framework";

const quiz = {
  schemaVersion: "1.0",
  id: "embed-quiz",
  slug: "embed-quiz",
  title: "Embed Quiz",
  description: "",
  tags: [],
  settings: {
    defaultFeedbackMode: "immediate",
    allowFeedbackModeToggle: true,
    shuffleQuestions: false,
    shuffleOptions: false,
    passingScore: 70,
    showCorrectAnswer: true,
    allowRetry: true,
    layout: "paginated",
    theme: "default",
    pools: {},
  },
  questions: [
    {
      id: "q1",
      type: "true-false",
      prompt: "<p>Pick one</p>",
      points: 1,
      tags: [],
      correctAnswer: true,
      labels: { true: "True", false: "False" },
    },
  ],
};

let snapshot;
function Probe() {
  const state = useQuizContext();
  const question = state.questions[0];
  snapshot = {
    count: state.questions.length,
    locked: state.isLocked(question.id),
    result: state.getResult(question.id),
    hasResult: state.hasResult(question.id),
  };
  return h(QuestionView, {
    question,
    answer: state.answers[question.id],
    onChange: () => {},
    showCorrectAnswer: false,
    seed: "embed",
  });
}

const html = render(
  h(
    MessagesProvider,
    { messages: createMessages() },
    h(QuizProvider, { quiz, persist: false }, h(Probe)),
  ),
);

if (!html.includes("Pick one")) throw new Error("QuestionView did not render");
if (snapshot.count !== 1) throw new Error("unexpected question count");
if (snapshot.locked !== false) throw new Error("isLocked should be false before checking");
if (snapshot.result !== undefined) throw new Error("getResult should be undefined before checking");
if (snapshot.hasResult !== false) throw new Error("hasResult should be false before checking");
console.log("embed fixture ok");
`,
  );
  run(process.execPath, ["embed-check.mjs"], { cwd: consumer });

  run(bin, ["init", "site"], { cwd: consumer, ...shellOptions });
  run(bin, ["build"], { cwd: join(consumer, "site"), ...shellOptions });
  if (!existsSync(join(consumer, "site", "dist", "index.html"))) {
    throw new Error("wqf build did not produce dist/index.html");
  }

  // Bundled translations and the service worker must work from an installed copy.
  const siteDir = join(consumer, "site");
  const configPath = join(siteDir, "quiz.config.json");
  const config = JSON.parse(readFileSync(configPath, "utf8"));
  writeFileSync(configPath, JSON.stringify({ ...config, locale: "fr", offline: true }, null, 2));
  run(bin, ["build"], { cwd: siteDir, ...shellOptions });
  const catalogPage = readFileSync(join(siteDir, "dist", "index.html"), "utf8");
  if (
    !catalogPage.includes('<html lang="fr" dir="ltr"') ||
    !catalogPage.includes("Aller au contenu")
  ) {
    throw new Error("the fr locale was not applied from the installed package");
  }
  if (!existsSync(join(siteDir, "dist", "sw.js"))) {
    throw new Error("offline: true did not produce sw.js");
  }
  console.log("locale and offline build ok");

  console.log(`Package smoke test passed (web-quiz-framework@${packageJson.version}).`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
