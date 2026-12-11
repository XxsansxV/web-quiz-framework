# UX, Interaction & Theming Design

This document specifies the learner experience, accessibility requirements, feedback workflows, and CSS theming architecture for `web-quiz-framework`.

---

## 1. Core User Journeys

### 1.1 Multi-Quiz Index / Catalog (`index.html`)
- **Purpose**: Serves as the landing page listing all built quizzes.
- **Controls**:
  - Instant search box filtering by title, description, or tags.
  - A single **Filters** menu containing category, difficulty (`beginner` / `intermediate` / `advanced`), and tag selects. Enabled filters appear beside it as removable chips with `✕` buttons (plus **Clear all**).
  - A **Settings** button (shared with the quiz runner) that opens the settings dialog with appearance (`Auto` / `Light` / `Dark`, persisted in `localStorage`), the default feedback mode applied to newly started quizzes, and a confirmed **Clear all local data** action.
- **Quiz Cards**:
  - Display title, description, category/difficulty badge, question count, estimated minutes, and tags.
  - Read `wqf:progress:v1:<quizSlug>` from `localStorage` to display live learner status:
    - **Not started**
    - **In progress** (`X / N` answered)
    - **Completed** (Best score percentage + Pass/Fail badge)
  - Show a review badge when the missed-question queue has entries.
  - When `includeSources` is enabled, an expandable **View source** panel shows the quiz's original JSON/Markdown file.
  - Primary CTA: **Start Quiz**, **Resume Quiz**, or **Review / Retry**.

### 1.2 Quiz Runner (`quizzes/<slug>/index.html`)
- **Top Bar**: Exit control (returns to the catalog), quiz title, optional exam countdown (`timeLimitSeconds`), and a **Settings** button on the right.
- **Settings dialog** (a native `<dialog>` modal, shown as a bottom sheet on narrow screens; closes with its `✕` button, a backdrop click, or `Escape`):
  - **Appearance**: `Auto` (follows the browser/OS preference), `Light`, or `Dark`, persisted in `localStorage`.
  - **Feedback**: `Immediate` or `Deferred` (when `settings.allowFeedbackModeToggle` is `true`), each with a one-line description of what it does.
  - **Print / handout**: renders every question and opens the print dialog.
  - **Saved data**: confirmed **Clear this quiz's data** and **Clear all local data** actions.
- **Intro Screen**: When `quiz.intro` exists, the quiz opens on a dedicated intro page (title, metadata, rich intro content). It shows **Start test**, or **Resume test** plus **Start over** when there is saved progress, and a **Study with flashcards** button. Quizzes without an intro open straight into answering; a completed attempt opens on the results screen.
- **Focused Workspace**: While taking the test, the interface shows only the question area and a sidebar—no catalog navigation.
  - **Sidebar** (sticky; stays in place while long questions scroll): question navigator with per-question state, progress bar, answered count, and the **Finish & View Results** / **Submit Quiz** action.
  - `"paginated"` (default): focused single-question card with `Previous` / `Next question` buttons.
  - `"scroll"`: all questions displayed vertically on one page; navigator entries scroll to the chosen question.
- **Whole-card options**: Every option card is a real `<label>`, so the entire visible card area activates its radio/checkbox.
- **Question pools**: questions sharing a `pool` are alternates; each attempt presents `settings.pools[pool]` of them (default `1`). The seeded draw is persisted with the attempt so reloads keep the same questions and retries rotate them.
- **Exam timer**: when `settings.timeLimitSeconds` is set, the countdown starts when answering begins, is shown in the top bar (red under a minute), survives reloads, and auto-submits at zero.
- **Hints**: Questions with a `hint` display a **Show Hint** toggle button. Opening a hint never deducts points in v1.
- **Study & print**: The intro and results screens offer a spaced-repetition **flashcard** mode (not the answering sidebar), and the settings dialog has a **Print / handout** action that renders every question before opening the print dialog (with a dedicated print stylesheet).

### 1.3 Immediate vs. Deferred Feedback & Mid-Quiz Switching
The mode is chosen from the **Settings** dialog, which explains each option. The framework prioritizes **non-destructive feedback switching** so learners can change modes at any point without losing work:

- **In `immediate` mode**:
  - Each question provides a **Check Answer** button (for `long-answer` in `self-assessment` mode, **Reveal Sample Answer & Rubric**).
  - Checking locks or highlights that question's result immediately, displaying:
    - Status badge (`Correct`, `Partial Credit`, `Incorrect`, or `Self-Graded`), points earned (`2 / 2 pts`),
    - Visual indicator on options/pairs/order items (correct vs. chosen),
    - `explanation` (and `correctAnswer` if `settings.showCorrectAnswer` is `true`).
  - Once all questions are answered/checked (or when clicking **Finish & View Results**), un-checked answered questions are graded and the Results screen opens.
- **In `deferred` mode**:
  - Questions do **not** show correctness or explanations while answering; **Check Answer** buttons are hidden.
  - Learners fill out answers freely across all questions and click **Submit Quiz** at the end to grade everything at once and open the Results & Review screen.
- **Switching Modes Mid-Quiz**:
  - **Immediate -> Deferred**: Draft answers stay intact. Previously checked questions retain their checked state (or stay locked with their earned score) while unchecked questions no longer show per-question check controls until final submission.
  - **Deferred -> Immediate**: All existing draft answers stay intact and remain editable; **Check Answer** buttons appear on every unanswered/unchecked question so the learner can verify answers immediately.

### 1.4 Long-Answer Grading UX
- **`self-assessment` mode**:
  1. Learner types their response into an accessible `<textarea>` (with live word count indicator when `minWords` or `maxWords` is set).
  2. When checking (in `immediate` mode) or during final review (in `deferred` mode before final score lock):
     - The compiled `sampleAnswer` is revealed.
     - If `rubric` exists, each criterion renders as an interactive checkbox with its point value (`[+2 pts]`). Checking boxes updates the question's earned score in real time.
     - If no `rubric` exists, three clear self-rating buttons appear: **Met expectations (100%)**, **Partially met (50%)**, **Not met (0%)**.
  3. Clicking **Confirm Self-Assessment** marks the question graded.
- **`keyword` mode**:
  1. Learner writes their response and submits/checks.
  2. Engine scores weighted keywords and highlights which expected concepts/keywords were detected vs. missed, alongside `sampleAnswer` and `explanation` (if provided).

### 1.5 Results & Review Screen
- Summary card showing:
  - Total score (`pointsEarned / maxPoints`), percentage, and **Passed** / **Not Passed** badge based on `settings.passingScore`.
  - Breakdown bar (Correct / Partial / Incorrect / Unanswered).
  - **Retry Quiz** button (if `settings.allowRetry` is `true`; clears current draft while preserving `bestScore` in `localStorage`) and **Back to All Quizzes** button.
- Full per-question review list showing prompt, learner's submitted answer, expected answer (if `showCorrectAnswer: true`), points earned, and `explanation`.
- **Performance by tag**: earned/max points per question tag, weakest first.
- **Attempt history** (last 20) with JSON/CSV export, and a **Copy share link** action that encodes the attempt summary into the URL fragment (`#wqf-result=...`) for a read-only shared view.
- **Missed-question queue**: non-correct questions are persisted in `localStorage`, removed once answered correctly, and surfaced as a badge on the catalog card.
- **Study with flashcards**: opens the spaced-repetition flashcard mode for this quiz.
- **Shared results**: a share link encodes the attempt summary (scores plus per-question status, never answers) in the URL fragment; opening it renders a read-only shared result with a link to take the quiz.

---

## 2. Accessibility & Interaction Specs (All Question Types)

Every interactive control must be fully operable via **keyboard only**, follow semantic ARIA patterns, and maintain a visible `:focus-visible` ring.

| Question Type | Interaction & Keyboard Accessibility Specification |
| --- | --- |
| `single-choice` | Semantic `<fieldset>` + `<legend>` with native `<input type="radio">` cards (arbitrary option count: 2, 3, 4, 5, ...). Arrow keys cycle options; `Space` selects. Rich content (code blocks, math, images) renders cleanly inside `<label>`. |
| `multi-select` | Semantic `<fieldset>` + `<legend>` with native `<input type="checkbox">` cards. `Tab` + `Space` toggles individual choices. Displays hint text `"Select all that apply"`. |
| `true-false` | Two large pill/card radio buttons rendering `labels.true` and `labels.false` inside a `<fieldset>`. Arrow keys or `Tab` + `Space` to select. |
| `short-answer` | Labeled `<input type="text">` (`aria-label` / `<label>`) with `Enter` triggering **Check Answer** in `immediate` mode (when appropriate). Displays subtle normalization hint only if `caseSensitive` is `true`. |
| `long-answer` | Labeled `<textarea>` with live `aria-live="polite"` word counter when `minWords`/`maxWords` are configured. Self-assessment rubric checkboxes are standard keyboard-focusable `<input type="checkbox">` elements. |
| `ordering` | Each item card includes explicit keyboard-focusable **Move Up (`↑`)** and **Move Down (`↓`)** `<button>` controls with descriptive `aria-label` (e.g., `"Move 'Validate schema' up to position 2"`), plus pointer drag-and-drop with a visible handle, a FLIP slide animation when items swap, and a live region announcing the new position (`"Moved to position 2 of 4"`). Never drag-and-drop only. |
| `matching` | Two-column card layout on wide screens; at `<= 640px` it becomes an accordion showing one left item at a time with its right-side choices underneath. Select a left card, then a right card (shuffled values plus distractors); each right value is used once and matched cards show their pair index. Cards are native `<button>`s, so `Tab`/`Enter`/`Space` work and arrow keys move focus within a column. |
| `terminal-output` | Terminal transcript in a monospace block (with a shell prompt) followed by radio output cards. Keyboard behavior matches `single-choice`. |
| `cloze` | Inline text inputs interleaved with the prompt text. Each input is labelled `Blank N`; `Arrow Up`/`Arrow Down` move between blanks while `Tab` leaves the question. |

**Keyboard model (all question types):**
- Focus starts on the first answer control when a question is shown.
- `Enter` on a focused option selects it (and toggles checkboxes); grading is always the explicit **Check answer** action.
- `Arrow Up` / `Arrow Down` move focus between options (or matching cards); `Tab` leaves the question.
- On `ordering`, `Arrow Up` / `Arrow Down` move focus between items and `Arrow Left` / `Arrow Right` reorder the focused item.
- On `matching`, activating a left card moves focus to the right column; choosing a match returns focus to the next unmatched left card.
- `Ctrl`/`Cmd + Enter` goes to the next question; `Shift + Enter` goes to the previous one.

Radio and checkbox controls are custom-drawn (not just accent-colored native inputs) with clear checked, focus-visible, hover, and disabled states.

**Touch:** `:hover` styles apply only under `@media (hover: hover) and (pointer: fine)`, so taps don't leave cards stuck in a hover state; `:active` and `:focus-visible` feedback still apply. When the shown question changes (previous/next, navigator, layout switch), the new card scrolls into view.

---

## 3. Visual Design & CSS Theming Architecture

### 3.1 Cascade Layering & Class Isolation
All styles are scoped with `.wqf-` classes and structured with CSS `@layer` so user overrides predictably win without `!important`:

```css
@layer wqf-reset, wqf-tokens, wqf-base, wqf-components, wqf-theme, wqf-overrides;
```

- `wqf-reset`: Minimal box-sizing, button/input normalization scoped inside `.wqf-root`.
- `wqf-tokens`: Default `--wqf-*` custom properties for light and dark (`[data-wqf-color-scheme="dark"]` or `@media (prefers-color-scheme: dark)` when set to auto).
- `wqf-base`: Typography, spacing rhythm, container layout, focus rings.
- `wqf-components`: Quiz cards, option rows, ordering buttons, matching grid, progress bar, badges, catalog filters.
- `wqf-theme`: Preset overrides (`[data-wqf-theme="minimal"]`, `[data-wqf-theme="vibrant"]`).
- `wqf-overrides`: Site-level `customCss` from `quiz.config.json`, then any per-quiz `customCss` (each a path or an ordered array of paths), concatenated inside `@layer wqf-overrides`.

### 3.2 Core Design Tokens (`--wqf-*`)

| Category | Token | Default Light Value | Purpose |
| --- | --- | --- | --- |
| Surface | `--wqf-bg` | `#f8fafc` | Page background |
| Surface | `--wqf-surface` | `#ffffff` | Card / question container background |
| Surface | `--wqf-surface-muted` | `#f1f5f9` | Secondary panels, hints, explanation boxes |
| Border | `--wqf-border` | `#cbd5e1` | Card and option borders |
| Text | `--wqf-text` | `#0f172a` | Primary body text |
| Text | `--wqf-text-muted` | `#475569` | Secondary labels, metadata |
| Brand | `--wqf-accent` | `#2563eb` | Primary buttons, active borders, focus ring |
| Brand | `--wqf-accent-contrast` | `#ffffff` | Text on accent buttons |
| Feedback | `--wqf-correct` | `#15803d` | Correct border/text |
| Feedback | `--wqf-correct-bg` | `#dcfce7` | Correct surface tint |
| Feedback | `--wqf-partial` | `#b45309` | Partial credit border/text |
| Feedback | `--wqf-partial-bg` | `#fef3c7` | Partial credit surface tint |
| Feedback | `--wqf-incorrect` | `#b91c1c` | Incorrect border/text |
| Feedback | `--wqf-incorrect-bg` | `#fee2e2` | Incorrect surface tint |
| Typography | `--wqf-font-sans` | `system-ui, -apple-system, sans-serif` | UI & prompt font |
| Typography | `--wqf-font-mono` | `ui-monospace, SFMono-Regular, monospace` | Inline code & code blocks |
| Layout | `--wqf-max-width` | `48rem` | Quiz container width (`72rem` for catalog) |
| Shape | `--wqf-radius-md` | `0.5rem` | Option cards & inputs |
| Shape | `--wqf-radius-lg` | `0.75rem` | Main quiz cards |
| Elevation | `--wqf-shadow-sm` | `0 1px 2px rgb(15 23 42 / 0.06)` | Subtle card elevation |

### 3.3 Built-In Theme Presets
Every preset supports both **light** and **dark** modes:
1. **`default`**: Sharp-cornered, high-contrast academic card design with bold color-filled hover and active states on options and buttons, balanced contrast, and crisp indigo/blue accents.
2. **`minimal`**: High-contrast editorial typography, zero shadows, flat hairline borders, generous whitespace, and monochrome accents.
3. **`vibrant`**: Bold rounded geometry, saturated gradient header accents, expressive feedback badges, and lively option states.

### 3.4 Customizing via `quiz.config.json`
Site authors can configure global theme defaults and inject custom stylesheets (`customCss` accepts one path or an ordered array). A quiz can override the site with `settings.theme` (where `"default"` inherits the site theme) and `settings.colorScheme`:

```json
{
  "title": "Engineering Assessments",
  "quizzesDir": "./quizzes",
  "outDir": "./dist",
  "theme": "default",
  "colorScheme": "auto",
  "customCss": "./styles/brand.css"
}
```

---

## 4. Rich Content Rendering Rules

- **Code Blocks (Shiki)**: Rendered in `<pre class="shiki ...">` with CSS variables (`--shiki-light`, `--shiki-dark`) switching automatically with color scheme; horizontal scroll (`overflow-x: auto`) on narrow screens plus a lightweight client-side **Copy** button enhancement.
- **Math (KaTeX)**: Self-hosted KaTeX CSS/fonts bundled in `dist/assets/katex/`. Display math (`$$...$$`) wraps in `.katex-display` with `overflow-x: auto` so wide equations never break mobile viewports.
- **Tables (GFM)**: Wrapped in a horizontally scrollable container with zebra striping and clear header borders.
- **Media (`<img>`, `<audio>`, `<video>`)**: Constrained to `max-width: 100%; height: auto; border-radius: var(--wqf-radius-md);`. `<audio>` and `<video>` render with native `controls` and avoid auto-play.
