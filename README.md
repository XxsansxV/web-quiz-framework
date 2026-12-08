# web-quiz-framework

A schema-driven static quiz site generator and client-side assessment framework. Write graded quizzes in validated **JSON** (`.json`) or **Markdown** (`.md`), and compile them into fast, accessible, self-contained static web pages with zero backend required.

> **Status:** v1 implementation complete (Phases 0–6): schema & validator CLI, Markdown parser & converter, pure grading/session engine, rich content compiler & static site generator, Preact client UI, theming presets, examples, and Playwright E2E suite. See [docs/PLAN.md](./docs/PLAN.md) for details.

---

## Core Capabilities (v1)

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
- **Immediate & Deferred Feedback**: Configure a quiz default (`immediate` or `deferred`) and allow learners to toggle modes seamlessly mid-quiz without losing progress.
- **Build-Time Rich Content**: Prompts, options, hints, sample answers, and explanations support GitHub Flavored Markdown, syntax-highlighted code blocks (Shiki), LaTeX math (KaTeX), and local relative images/audio/video—pre-compiled and sanitized at build time with zero client-side Markdown parser overhead.
- **Multi-Quiz Index & Client Persistence**: Automatically generates a searchable, filterable catalog page with per-quiz progress and best-score badges stored in `localStorage`.
- **Theming & CSS Architecture**: Isolated `.wqf-*` styles structured with CSS `@layer` cascade rules and `--wqf-*` design tokens, shipping built-in light/dark presets plus user CSS overrides.
- **Zero-Backend Static Output**: Built artifacts (`dist/`) deploy directly to GitHub Pages, Netlify, Cloudflare Pages, S3, or any static file server.

---

## Planned CLI Overview (`wqf`)

The framework ships a CLI (`wqf` / `web-quiz`) for authoring, validation, local preview, and static builds:

| Command | Purpose |
| --- | --- |
| `wqf validate <path...>` | Validate `.json` or `.md` quiz files against the canonical schema (`1.0`) with file/line/column diagnostics. |
| `wqf convert <input> --to json\|md` | Convert between Markdown and canonical JSON quiz formats. |
| `wqf build` | Compile all quizzes and media assets into a static multi-quiz site (`dist/`). |
| `wqf dev` | Start a local Vite-powered development server with live reload on quiz or theme edits. |
| `wqf init [dir]` | Scaffold a starter quiz project with `quiz.config.json`, sample quizzes, and custom CSS hooks. |

---

## Documentation Map

All contributors—human or AI agent—should read the documentation below before modifying or adding code so implementations remain aligned:

- [**AGENTS.md**](./AGENTS.md) — Contributor & AI-agent guardrails, architectural invariants, module boundaries, and change checklists.
- [**CONTRIBUTING.md**](./CONTRIBUTING.md) — Setup, scripts, architecture rules, and the change/test checklist for contributors.
- [**docs/GUIDE.md**](./docs/GUIDE.md) — Practical guide to authoring quizzes, configuring the site, theming, and deploying the generated pages.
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
- **Build & Test**: Vite, `tsup` / `tsc`, Vitest, Playwright

---

## License

Licensed under the [MIT License](./LICENSE).
