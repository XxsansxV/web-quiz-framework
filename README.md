# web-quiz-framework

A schema-driven static quiz site generator and client-side assessment framework. Write graded quizzes in validated **JSON** (`.json`) or **Markdown** (`.md`), and compile them into fast, accessible, self-contained static web pages with zero backend required.

## AI Usage and Security Disclaimers
Outside of the idea and the direction, everything in this repo is entirely AI. This includes the code, docs, as well as most of the architecture. All of the functionality do get tested by me (the maintainer at this time, XxsansxV). But, I do not guarantee safety or bug-freeness in this code, and therefore do not recommend the usage of this framework for critical infrastructure.

Use at your own risk; this software gives no guarantee.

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

**Live demo:** <https://xxsansxv.github.io/web-quiz-framework/>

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
- **Multi-Quiz Index & Client Persistence**: Automatically generates a searchable, filterable catalog page with per-quiz progress, best-score, and review badges stored in `localStorage`.
- **Results, Review & Study**: Per-tag performance analytics, attempt history with JSON/CSV export, shareable result links (encoded in the URL fragment), a persisted missed-question queue, and a spaced-repetition flashcard mode.
- **Interop & Printing**: Import CSV or Anki text exports, export CSV/QTI 2.1/SCORM 1.2 packages, and print handouts with a dedicated print stylesheet.
- **Theming & CSS Architecture**: Isolated `.wqf-*` styles structured with CSS `@layer` cascade rules and `--wqf-*` design tokens, shipping three preset themes with light/dark support plus site-wide and per-quiz CSS overrides.
- **i18n & Site Extras**: Overridable UI strings (`locale` + `messages`), logo, footer links, analytics hook, favicon, and per-quiz custom CSS.
- **Zero-Backend Static Output**: Built artifacts (`dist/`) deploy directly to GitHub Pages, Netlify, Cloudflare Pages, S3, or any static file server.

---

## CLI Overview

The framework ships a CLI (`wqf`, `web-quiz`, or `web-quiz-framework`):

| Command | Purpose |
| --- | --- |
| `wqf validate <path...>` | Validate `.json` or `.md` quiz files against the canonical schema (`1.0`) with file/line/column diagnostics. |
| `wqf convert <input> --to json\|md` | Convert between Markdown and canonical JSON quiz formats. |
| `wqf import <file.csv\|file.txt>` | Import CSV or Anki text Q/A rows as a quiz. |
| `wqf export <quiz> --format csv\|qti\|scorm` | Export a question table, QTI 2.1 package, or SCORM 1.2 content package. |
| `wqf build` | Compile all quizzes and media assets into a static multi-quiz site (`dist/`). |
| `wqf dev` | Start a local Vite-powered development server with live reload on quiz or theme edits. |
| `wqf init [dir]` | Scaffold a starter quiz project with `quiz.config.json`, sample quizzes, and custom CSS hooks. |

---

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
- [**docs/PLAN.md**](./docs/PLAN.md) — Phased implementation roadmap (Phases 0–6), verification gates, and explicit v1 non-goals.

---

## Tech Stack Summary

- **Language & Runtime**: TypeScript (strict mode, ESM-only), Node.js `>= 20`
- **Schema & Validation**: Zod + generated JSON Schema (`schemas/quiz.schema.json`)
- **Markdown & Rich Content**: `unified`, `remark-parse`, `remark-frontmatter`, `remark-gfm`, `remark-directive`, `remark-math`, `rehype-katex`, `@shikijs/rehype`, `rehype-sanitize`
- **Client UI**: Preact + pure framework-agnostic TypeScript engine (`src/engine/`)
- **Embeddable API**: `QuizPlayer`, `useQuiz`, `QuizProvider`, `useQuizContext`, and the question components, plus subpath exports (`web-quiz-framework`, `./client`, `./engine`, `./schema`, `./styles.css`)
- **Build & Test**: Vite, `tsup` / `tsc`, Vitest, Playwright

---

## License

Licensed under the [MIT License](./LICENSE).
