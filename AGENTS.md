# AGENTS.md — Contributor & AI-Agent Guardrails

This file defines the non-negotiable architectural invariants, module boundaries, and workflow rules for `web-quiz-framework`. Read this before designing or implementing changes so contributors and agents do not drift from the agreed architecture.

---

## 1. Core Architectural Invariants

1. **Single Canonical Schema (`schemaVersion: "1.0"`)**
   - `src/schema/` (implemented with **Zod**) is the single source of truth for TypeScript types, runtime validation, and generated JSON Schema (`schemas/quiz.schema.json`).
   - Both `.json` and `.md` parsers **must** compile into the exact same validated `QuizDocument` representation.
   - Downstream stages (`src/content/`, `src/engine/`, `src/generator/`, `src/client/`) must never branch on whether a quiz originated from `.json` or `.md`.

2. **Pure Grading & Session Engine (`src/engine/`)**
   - `src/engine/` must be pure, deterministic TypeScript with **zero** DOM APIs (`window`, `document`, `localStorage`), **zero** Preact imports, and **zero** Node built-in imports (`fs`, `path`, etc.).
   - All grading formulas, shuffling (deterministic PRNG), immediate/deferred state transitions, and score aggregation live in `src/engine/` so they can be tested headlessly in Vitest.

3. **Build-Time Rich Content & Mandatory Sanitization**
   - Markdown, GFM tables, LaTeX math (`remark-math` + `rehype-katex`), and syntax highlighting (`@shikijs/rehype`) **must** be compiled at build time inside `src/content/`.
   - Never ship a Markdown parser, KaTeX auto-renderer, or Shiki highlighter in the client runtime bundle.
   - Every compiled HTML fragment **must** pass through `rehype-sanitize` with the documented allowlist before embedding into `CompiledQuiz` or rendering in the browser. Never render unsanitized HTML.

4. **Strict Module Boundaries**
   Dependencies may only flow downward as defined below:

   | Module | Allowed Imports | Forbidden Imports |
   | --- | --- | --- |
   | `src/schema/` | `zod` | Everything else in `src/` |
   | `src/parsers/` | `src/schema/`, `unified`/`remark-*`, `yaml` | `src/content/`, `src/engine/`, `src/client/`, `src/generator/` |
   | `src/content/` | `src/schema/`, `unified`/`remark-*`/`rehype-*`, `@shikijs/rehype` | `src/parsers/`, `src/engine/`, `src/client/`, `src/generator/` |
   | `src/engine/` | `src/schema/` (types/constants only) | DOM, Preact, Node `fs`/`path`, `src/parsers/`, `src/content/`, `src/generator/` |
   | `src/client/` | `src/schema/` (types), `src/engine/`, `preact` | Node built-ins, `src/parsers/`, `src/content/`, `src/generator/` |
   | `src/generator/` | `src/schema/`, `src/parsers/`, `src/content/`, `src/engine/`, `vite` | Direct DOM rendering (templates emit static HTML + mount client bundle) |
   | `src/cli/` | `src/schema/`, `src/parsers/`, `src/generator/` | `src/client/` internals |

5. **CSS Isolation & Token Discipline**
   - All framework classes must use the `.wqf-` prefix (e.g., `.wqf-card`, `.wqf-option`).
   - All CSS custom properties must use the `--wqf-` prefix (e.g., `--wqf-bg`, `--wqf-accent`).
   - All framework stylesheets must declare and live inside the ordered `@layer` cascade:
     `wqf-reset`, `wqf-tokens`, `wqf-base`, `wqf-components`, `wqf-theme`, `wqf-overrides`.
   - Do not introduce external CSS frameworks (Tailwind, Bootstrap, etc.) into the client UI or built-in themes.

6. **Accessibility Is Non-Negotiable**
   - All **question types** (`single-choice`, `multi-select`, `true-false`, `short-answer`, `long-answer`, `ordering`, `matching`, `terminal-output`, `cloze`) must be 100% operable with keyboard only—including reordering items in `ordering` (e.g., move-up/move-down controls, not drag-and-drop only) and pairing items in `matching`.
   - Use semantic HTML (`fieldset`, `legend`, `label`, `button`, `aria-live`, `aria-pressed`, `aria-describedby`) and preserve visible `:focus-visible` indicators.

7. **Respect v1 Scope Boundaries**
   - Client-side only (no backend, auth, server grading, or leaderboards).
   - No plugin runtime/registry API in v1.
   - No WYSIWYG quiz editor in v1.
   - Do not add unrequested abstractions or speculative future-proofing that breaks simplicity.

---

## 2. Change Synchronization Checklist

Whenever you modify or extend a core contract, update **all** affected layers together in the same change:

- **Adding or modifying a question field or type**:
  1. `src/schema/` (Zod definition + regenerate `schemas/quiz.schema.json`)
  2. `src/parsers/markdown.ts` (directive/attribute parsing) and `src/parsers/serializer.ts` (Markdown output for `convert`)
  3. `src/content/` (compile any new rich-content fields)
  4. `src/engine/` (grading logic, shuffle handling, validation of answer payloads)
  5. `src/client/` (question component + accessibility + review rendering)
  6. `docs/SCHEMA.md` (canonical JSON + Markdown spec) and `docs/DESIGN.md` (if UX changed); `README.md`, `docs/GUIDE.md`, and `docs/LLM.md` when the type list or Markdown syntax changes
  7. Unit tests covering schema, `.md` parity, grading formulas, and UI behavior
- **Adding or changing a CLI flag/command**:
  - Update `src/cli/`, `README.md`, `docs/ARCHITECTURE.md`, and `docs/GUIDE.md`.
- **Adding or changing a `--wqf-*` token or theme preset**:
  - Update theme CSS files and `docs/DESIGN.md`.
- **Completing a roadmap milestone**:
  - Update task status in `docs/PLAN.md`.

---

## 3. Engineering & Testing Conventions

- **TypeScript**: Strict mode (`"strict": true`, `noUncheckedIndexedAccess: true`), ESM-only (`"type": "module"`), explicit return types on public module APIs.
- **No regex Markdown parsing**: Always parse `.md` quizzes via the `unified` / `remark` AST (`remark-parse`, `remark-frontmatter`, `remark-gfm`, `remark-directive`) and report diagnostics with file path, line, column, and schema path.
- **Testing**:
  - Use **Vitest** for unit and integration tests (`src/schema`, `src/parsers`, `src/content`, `src/engine`, `src/cli`).
  - Maintain round-trip parity tests verifying that equivalent `.md` and `.json` quizzes parse to identical `QuizDocument` objects.
  - Keep grading tests exhaustive for edge cases (partial credit bounds, whitespace/case/regex normalization, self-assessment rubric totals, keyword weights, deterministic shuffle never matching solution when `items.length >= 2`).
- **Source of Truth Hierarchy**: When in doubt about intended behavior, check `docs/SCHEMA.md` (data & grading), `docs/ARCHITECTURE.md` (structure & pipeline), `docs/DESIGN.md` (UX & theming), and `docs/PLAN.md` (phase scope).
