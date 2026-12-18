<p align="center">
  <img src="./assets/wqf-logo.svg" width="112" alt="" />
</p>
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/wqf-wordmark-dark.svg" />
    <img src="./assets/wqf-wordmark.svg" width="480" alt="Web Quiz Framework" />
  </picture>
</p>

# web-quiz-framework

A schema-driven static quiz site generator and client-side assessment framework. Write graded quizzes in validated **JSON** (`.json`) or **Markdown** (`.md`), and compile them into fast, accessible, self-contained static web pages with zero backend required.

![The catalog page of the example site: a search box, category, difficulty, and tag filters, and three quiz cards with cover images, metadata, tags, and Start quiz buttons](./docs/images/catalog.png)

## AI Usage and Security Disclaimers
Outside of the idea and the direction, almost everything in this repo is made with AI Agents. This includes the code, docs, as well as most of the architecture. All of the functionality do get tested by me (the maintainer at this time, XxsansxV). But, I do not guarantee safety or bug-freeness in this code, and therefore do not recommend the usage of this framework for critical infrastructure.
Though, there were several commits entirely written by me (like this README edit, duh; cli color wiring; testing).

Use at your own risk; this software gives no guarantee.

**Quizzes are for practice and self-study, not secure exams.** Grading runs in the browser, so every quiz page contains its answer key, and anyone can read it in the page source or developer tools. Shared result links are likewise unverified. Use a server-graded system when results must be trustworthy.

## Quick Start

```bash
# Scaffold a starter workspace (config, sample JSON + Markdown quizzes, CSS hooks)
npx web-quiz-framework init my-quiz-site
cd my-quiz-site

# Preview at http://localhost:4173 with live reload
npx web-quiz-framework dev

# Build the deployable static site into ./dist
npx web-quiz-framework build
```

Or install the CLI once and use `wqf`:

```bash
npm install -g web-quiz-framework
wqf init my-quiz-site
```

Then edit the quizzes in `quizzes/` and run `wqf validate quizzes/` before building. New to authoring? Read the [guide](./docs/GUIDE.md). Generating quizzes with an LLM? Start from [docs/LLM.md](./docs/LLM.md).

> **Status:** Feature-complete for the documented v1 scope and published on npm as [`web-quiz-framework`](https://www.npmjs.com/package/web-quiz-framework). See [docs/PLAN.md](./docs/PLAN.md) for the roadmap and non-goals.

**Live demo:** <https://xxsansxv.github.io/web-quiz-framework/> (also in [French](https://xxsansxv.github.io/web-quiz-framework/fr/) and [Arabic, right to left](https://xxsansxv.github.io/web-quiz-framework/ar/); the "Web Basics Check" quiz shows integrity mode)

---

## Core Capabilities

- **Dual Authoring Formats**: Author quizzes in strict canonical `.json` (ideal for programmatic/LLM generation and IDE autocomplete via JSON Schema) or human-friendly `.md` (YAML frontmatter + CommonMark directives). Both compile to the exact same validated `QuizDocument` (`schemaVersion: "1.0"`).
- **9 Graded Question Types**:
  - `single-choice` — Variable number of options (`>= 2`; supports 3, 4, 5, or more per question).
  - `multi-select` — Multiple correct options with configurable `exact` or `partial` scoring.
  - `true-false` — Boolean question with optional custom localized labels.
  - `short-answer` — Exact string list and/or regular expression matching with whitespace and case normalization controls.
  - `long-answer` — Client-side graded via interactive rubric `self-assessment` (with model answer) or weighted `keyword` matching, plus optional word-count bounds.
  - `ordering` — Sequence ordering with deterministic presentation shuffling and `exact` or `partial` scoring.
  - `matching` — Left-to-right pair matching with optional distractors and `exact` or `partial` scoring.
  - `terminal-output` — Shell command transcript with multiple-choice output options.
  - `cloze` — Fill-in-the-blank prompt with per-blank accepted answers and `exact` or `partial` scoring.
- **Flexible Attempts**: Question pools draw `k of n` variants per attempt, an optional exam countdown auto-submits at zero, and learners can switch between `immediate` and `deferred` feedback mid-quiz without losing answers.
- **Build-Time Rich Content**: Prompts, options, hints, sample answers, and explanations support GitHub Flavored Markdown, syntax-highlighted code blocks (Shiki), LaTeX math (KaTeX), and local relative images/audio/video—pre-compiled and sanitized at build time with zero client-side Markdown parser overhead.
- **Multi-Quiz Index & Client Persistence**: Automatically generates a searchable, filterable catalog page with optional cover images and per-quiz progress, best-score, and review badges stored in `localStorage`.
- **Results, Review & Study**: Per-tag performance analytics, attempt history with JSON/CSV export, shareable result links (encoded in the URL fragment), a persisted missed-question queue, and a spaced-repetition flashcard mode.
- **Interop & Printing**: Import CSV or Anki text exports, export CSV/QTI 2.1/SCORM 1.2 packages, and print handouts with a dedicated print stylesheet.
- **Theming & CSS Architecture**: Isolated `.wqf-*` styles structured with CSS `@layer` cascade rules and `--wqf-*` design tokens. Four preset themes with light/dark support: a Material Design 3 Expressive `default` (with a palette generated at build time from one `themeSeed` color), `minimal`, `vibrant`, and `classic` (the original look), plus site-wide and per-quiz CSS overrides.
- **Translations & Right-to-Left**: Bundled UI translations (Spanish, French, German, Indonesian, Arabic) chosen by `locale`, per-string `messages` overrides, and mirrored right-to-left layouts.
- **Integrity Mode & Attempt Events**: Opt-in per-quiz integrity mode records leaving the page, leaving full screen, and copying, with warnings or automatic submission (a classroom deterrent, stated as such); `wqf:*` DOM events let a site forward attempts to its own endpoint.
- **Offline & Portable Progress**: Opt-in `offline: true` caches the whole site with a service worker; learners can back up their progress to a file and restore it in another browser.
- **Site Extras**: Logo, footer links, analytics hook, favicon, self-hosted fonts, and per-quiz custom CSS.
- **Zero-Backend Static Output**: Built artifacts (`dist/`) deploy directly to GitHub Pages, Netlify, Cloudflare Pages, S3, or any static file server.

---

## Screenshots

Questions get feedback as soon as they're checked, with code highlighted and math typeset at build time:

![A single-choice question about HTTP status codes with a highlighted code block, inline math, the correct option marked, and a green "Correct" feedback panel; a question navigator sits beside it](./docs/images/question.png)

The results page scores the attempt and reviews every question, with flashcards and a share link:

![The results page: 12 of 18 points, a Passed badge, Retry quiz, Study with flashcards, and Copy share link buttons, and a list of reviewed questions with their points](./docs/images/results.png)

Dark mode follows the system or the Settings menu. Every question type works with the keyboard alone, including ordering (`Alt + ↑/↓`):

![An ordering question in dark mode: four pipeline stages, each with move-up and move-down buttons, and Check answer and Next question buttons](./docs/images/question-dark.png)

The interface comes in English, Spanish, French, German, Indonesian, and Arabic, and mirrors for right-to-left languages. A quiz in another language than the site keeps its own direction (`lang`), like this English quiz on the Arabic demo:

![The same question on the Arabic demo: buttons, labels, and the question panel in Arabic and mirrored right to left, while the English question, options, and feedback read left to right](./docs/images/question-rtl.png)

On phones, the question list moves behind a button in a compact top bar:

<img src="./docs/images/phone.png" width="300" alt="The same single-choice question with its feedback on a phone-sized screen, with a compact top bar showing 1 of 9">

## CLI Overview

The framework ships a CLI (`wqf`, `web-quiz`, or `web-quiz-framework`):

| Command | Purpose |
| --- | --- |
| `wqf validate [path...]` | Validate `.json` or `.md` quiz files against the canonical schema (`1.0`) with file/line/column diagnostics; without paths, check the whole site the way `wqf build` does, without writing it. |
| `wqf convert <input> --to json\|md` | Convert between Markdown and canonical JSON quiz formats. |
| `wqf import <file.csv\|file.txt>` | Import CSV or Anki text Q/A rows as a quiz. |
| `wqf export <quiz> --format csv\|qti\|scorm` | Export a question table, QTI 2.1 package, or SCORM 1.2 content package. |
| `wqf build` | Compile all quizzes and media assets into a static multi-quiz site (`dist/`). Remote files fail the build unless allowed (`externalResources`, or `--allow-external-resources`). |
| `wqf dev` | Start a local Vite-powered development server with live reload on quiz or theme edits. |
| `wqf init [dir]` | Scaffold a starter quiz project with `quiz.config.json`, sample quizzes, and custom CSS hooks. |

Output is colored on a terminal. Pass `--no-color` (every command except `init`) or set `NO_COLOR` to turn it off; `FORCE_COLOR=1` turns it on for a pipe. Content written to stdout is never colored.

---

## API Stability

From 1.0, these follow semantic versioning: a breaking change to any of them needs a major release, and additions (new optional fields, flags, exports, or tokens) come in minor releases.

- **Quiz format**: `schemaVersion: "1.0"` JSON, the Markdown syntax, and `schemas/quiz.schema.json`.
- **Site config**: the `quiz.config.json` fields and `schemas/config.schema.json`.
- **CLI**: commands, flags, exit codes, and `wqf validate --format json` output.
- **Package exports**: everything exported from `web-quiz-framework` (and `./client`), `./engine`, `./schema`, and `./styles.css`, including their TypeScript types. No Zod schema is exported: validate with `validateQuiz` and `parseSiteConfig`, so a Zod upgrade never breaks your code.
- **Generated site**: page URLs (`index.html`, `quizzes/<slug>/`), the embedded data blocks (`wqf-ui-data`, `wqf-quiz-data`, `wqf-quiz-key`), `localStorage` keys (old keys are migrated, never dropped), the backup file format, and share links.
- **Attempt events**: the `wqf:*` event names and their `detail` payloads (`version: 1`).
- **Styling**: the `--wqf-*` custom properties and the `@layer` names and order.

Not covered:

- **Implementing your own `QuizGrader`** (experimental until the protected mode ships). Using the default grader is covered.
- **`.wqf-*` class names and the page markup.** They change as the UI improves; renames are listed in the changelog. Style through `--wqf-*` tokens where you can.
- **Wording**: UI strings and bundled translations can be reworded in any release (message keys are covered).
- Anything not exported from the package entry points.

The full list is kept in [`tests/api/public-surface.txt`](./tests/api/public-surface.txt), which a test checks on every change. Changes are listed in [CHANGELOG.md](./CHANGELOG.md).

## Documentation Map

All contributors—human or AI agent—should read the documentation below before modifying or adding code so implementations remain aligned:

- [**AGENTS.md**](./AGENTS.md) — Contributor & AI-agent guardrails, architectural invariants, module boundaries, and change checklists.
- [**CONTRIBUTING.md**](./CONTRIBUTING.md) — Setup, scripts, architecture rules, and the change/test checklist for contributors.
- [**docs/GUIDE.md**](./docs/GUIDE.md) — Practical guide to authoring quizzes, configuring the site, theming, and deploying the generated pages.
- [**docs/TUTORIAL.md**](./docs/TUTORIAL.md) — Step-by-step walkthrough from an empty workspace to a deployed quiz site.
- [**docs/LLM.md**](./docs/LLM.md) — Prompt template and minimal per-type examples for generating quizzes with an LLM.
- [**docs/FAQ.md**](./docs/FAQ.md) — Common questions about authoring, grading, deployment, and customization.
- [**docs/ARCHITECTURE.md**](./docs/ARCHITECTURE.md) — End-to-end build and runtime pipeline, module responsibilities, tech stack rationale, security model, and `localStorage` contract.
- [**docs/SCHEMA.md**](./docs/SCHEMA.md) — Complete canonical JSON schema (`schemaVersion: "1.0"`), Markdown `.md` directive syntax, grading formulas, and validation rules for all question types.
- [**docs/DESIGN.md**](./docs/DESIGN.md) — User journeys, immediate/deferred feedback rules, keyboard accessibility specs, CSS `@layer` cascade, `--wqf-*` tokens, and built-in themes.
- [**CHANGELOG.md**](./CHANGELOG.md) — Release notes, with upgrade steps for breaking changes.
- [**docs/UPGRADING.md**](./docs/UPGRADING.md) — Every breaking change from 0.7 to 1.0 in one place, by audience.
- [**docs/PLAN.md**](./docs/PLAN.md) — Phased implementation roadmap (Phases 0–6), verification gates, and explicit v1 non-goals.

---

## Tech Stack Summary

- **Language & Runtime**: TypeScript (strict mode, ESM-only), Node.js `>= 20`
- **Schema & Validation**: Zod + generated JSON Schema (`schemas/quiz.schema.json`)
- **Markdown & Rich Content**: `unified`, `remark-parse`, `remark-frontmatter`, `remark-gfm`, `remark-directive`, `remark-math`, `rehype-katex`, `@shikijs/rehype`, `rehype-sanitize`
- **Client UI**: Preact + pure framework-agnostic TypeScript engine (`src/engine/`)
- **Embeddable API**: `QuizPlayer`, `useQuiz`, `QuizProvider`, `useQuizContext`, and the question components, plus subpath exports (`web-quiz-framework`, `./client`, `./engine`, `./schema`, `./styles.css`)
- **Build & Test**: Vite, `tsup` / `tsc`, Vitest, Playwright (with axe accessibility scans and opt-in screenshot tests)

---

## License

Licensed under the [MIT License](./LICENSE).
