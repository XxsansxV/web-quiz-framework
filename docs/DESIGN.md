# UX, Interaction & Theming Design

This document specifies the learner experience, accessibility requirements, feedback workflows, and CSS theming architecture for `web-quiz-framework`.

---

## 1. Core User Journeys

### 1.1 Multi-Quiz Index / Catalog (`index.html`)
- **Purpose**: Serves as the landing page listing all built quizzes.
- **Header**: logo, site title and description, and a **Settings** button (shared with the quiz runner) that opens the settings dialog with appearance (`Auto` / `Light` / `Dark`, persisted in `localStorage`), the default feedback mode applied to newly started quizzes, and a confirmed **Clear all local data** action. On phones the title and description wrap below the logo and Settings button.
- **Controls**:
  - Instant search box filtering by title, description, or tags.
  - Category, difficulty (`beginner` / `intermediate` / `advanced`), and tag selects shown inline beside the search on wide screens. At `<= 640px` a **Filters** button (with a count of enabled filters, `aria-expanded`) sits beside the search and opens the selects below as a compact two-column panel. A status row below shows the result count and each enabled filter as a removable chip (plus **Clear all**).
- **Quiz Cards**:
  - The whole card is one link (the title link is stretched over the card), so there is a single tab stop per quiz. The description is clamped to three lines.
  - A metadata line (`·`-separated: question count, estimated minutes, capitalized difficulty, category) and outlined tag chips.
  - Read `wqf:progress:v1:<quizSlug>` from `localStorage` to display live learner status:
    - **Not started**
    - **In progress** (`X / N` answered)
    - **Completed** (Best score percentage + Pass/Fail badge)
  - Show a review badge when the missed-question queue has entries.
  - When `includeSources` is enabled, a small **View source** button opens the quiz's original JSON/Markdown file in a dialog instead of growing the card.
  - The card's call to action reads **Start quiz**, **Resume quiz**, or **Review / Retry**.

### 1.2 Quiz Runner (`quizzes/<slug>/index.html`)
- **Top Bar**: Exit control (returns to the catalog; **Back** in flashcards), quiz title (the page's `h1` only while answering), optional exam countdown with a clock icon and a "Time left" label (`timeLimitSeconds`), a **Questions** button showing `n / N` below `1100px`, and a **Settings** button on the right. A thin progress line runs along its bottom edge.
- **Skip link**: every page starts with a **Skip to content** link to `#wqf-main`.
- **Settings dialog** (a native `<dialog>` modal, shown as a bottom sheet on narrow screens; closes with its `✕` button, a backdrop click, or `Escape`):
  - **Appearance**: `Auto` (follows the browser/OS preference), `Light`, or `Dark`, persisted in `localStorage`.
  - **Feedback**: `Immediate` or `Deferred` (when `settings.allowFeedbackModeToggle` is `true`), each with a one-line description of what it does.
  - **Print / handout**: renders every question and opens the print dialog.
  - **Saved data**: confirmed **Clear this quiz's data** and **Clear all local data** actions.
- **Intro Screen**: When `quiz.intro` exists, the quiz opens on a dedicated intro card (title, metadata, rich intro content). It shows **Start quiz**, or **Resume quiz** plus **Start over** when there is saved progress, and a **Study with flashcards** button. Quizzes without an intro open straight into answering; a completed attempt opens on the results screen.
- **Focused Workspace**: While taking the quiz, the interface shows only a reading column (`--wqf-width-reading`) and the question panel—no catalog navigation.
  - **Question panel**: navigator with per-question state (current question marked with `aria-current="step"` and an underline; checked questions tinted by status), progress bar, and answered count. At `>= 1100px` it is a sticky sidebar; below that it is a bottom sheet opened from the top bar's **Questions** button, closed with its `✕` button, the backdrop, `Escape`, or by picking a question (focus returns to the toggle). The panel has no Finish button.
  - `"paginated"` (default): one question card. Its action bar holds **Check answer** (primary, immediate mode) on the left and quiet **Previous** plus **Next question** on the right. On the last question **Next question** becomes **Finish quiz**. While the question can still be checked, Next/Finish is styled secondary so Check is the one primary action.
  - `"scroll"`: all questions displayed vertically on one page; navigator entries scroll to the chosen question. A single **Finish quiz** bar follows the last question.
- **Finishing**: there is exactly one Finish control per layout. If questions are unanswered (or, in immediate mode, answered but unchecked), **Finish quiz** opens a confirmation dialog listing them as **Question N** buttons that jump there; **Keep answering** (focused by default) closes it and **Finish anyway** grades everything. The exam timer still finishes automatically at zero.
- **Stage changes**: moving between intro, answering, self-review, results, and flashcards scrolls to the top and moves focus to the new screen's heading.
- **Whole-card options**: Every option card is a real `<label>`, so the entire visible card area activates its radio/checkbox.
- **Question pools**: questions sharing a `pool` are alternates; each attempt presents `settings.pools[pool]` of them (default `1`). The seeded draw is persisted with the attempt so reloads keep the same questions and retries rotate them.
- **Exam timer**: when `settings.timeLimitSeconds` is set, the countdown starts when answering begins, is shown in the top bar (red under a minute, never above the limit), survives reloads, and auto-submits at zero.
- **Hints**: Questions with a `hint` display a **Show hint** toggle button. Opening a hint never deducts points in v1.
- **Study & print**: The intro and results screens offer a spaced-repetition **flashcard** mode (not the answering sidebar), and the settings dialog has a **Print / handout** action that renders every question before opening the print dialog (with a dedicated print stylesheet). Flashcard rating buttons (**Again**, **Hard**, **Good**, **Easy**, keys `1`–`4`) are each tinted and outlined in their own feedback color (incorrect, partial, accent, correct) and preview the next review interval.

### 1.3 Immediate vs. Deferred Feedback & Mid-Quiz Switching
The mode is chosen from the **Settings** dialog, which explains each option. The framework prioritizes **non-destructive feedback switching** so learners can change modes at any point without losing work:

- **In `immediate` mode**:
  - Each question provides a **Check answer** button (for `long-answer` in `self-assessment` mode, **Reveal sample answer & rubric**). When it is disabled, a short help text linked with `aria-describedby` says why. An `ordering` question can be checked in its shown order without being touched.
  - Checking locks that question immediately. Locked controls keep full text contrast (only their editing affordances such as move buttons and drag handles disappear) and display:
    - A feedback box with a status icon and label (`Correct`, `Partial credit`, `Incorrect`, or `Self-graded`) and points earned (`2 / 2 pts`, at most two decimals),
    - When `settings.showCorrectAnswer` is `true`, a status on options/pairs/order items that never relies on color alone: a border style plus a text label (**Your answer** with an icon, **Correct answer**, **Missed**, **Correct position**, **Should be #N**, **Correct match: X**),
    - `explanation`.
  - **Finish quiz** grades un-checked answered questions and opens the Results screen.
- **In `deferred` mode**:
  - Questions do **not** show correctness, explanations, or sample answers while answering; **Check answer** and **Reveal sample answer & rubric** buttons are hidden.
  - Learners fill out answers freely across all questions and click **Finish quiz** at the end to grade everything at once and open the Results & Review screen (after the self-assessment review when there are self-assessed essays).
- **Switching Modes Mid-Quiz**:
  - **Immediate -> Deferred**: Draft answers stay intact. Previously checked questions retain their checked state (or stay locked with their earned score) while unchecked questions no longer show per-question check controls until final submission.
  - **Deferred -> Immediate**: All existing draft answers stay intact and remain editable; **Check answer** buttons appear on every unanswered/unchecked question so the learner can verify answers immediately.

### 1.4 Long-Answer Grading UX
- **`self-assessment` mode**:
  1. Learner types their response into an accessible `<textarea>` (with live word count indicator when `minWords` or `maxWords` is set; the out-of-range style appears only after the field has been left once).
  2. In `immediate` mode, **Reveal sample answer & rubric** shows the assessment. In `deferred` mode nothing is revealed while answering; the assessment appears only on the **Self-assessment review** screen after **Finish quiz**, where each essay is shown once with the learner's response as read-only text:
     - The compiled `sampleAnswer`.
     - If `rubric` exists, each criterion renders as a checkbox row with its point value (`+2 pts`), plus a **None of these** button for an explicit zero.
     - If no `rubric` exists, three self-rating buttons appear: **Met expectations (100%)**, **Partially met (50%)**, **Not met (0%)**.
  3. Clicking **Confirm self-assessment** marks the question graded. On the review screen, **Finalize score** stays disabled (with a help text saying why) until every essay is confirmed.
- **`keyword` mode**:
  1. Learner writes their response and submits/checks.
  2. Engine scores weighted keywords and highlights which expected concepts/keywords were detected vs. missed, alongside `sampleAnswer` and `explanation` (if provided).

### 1.5 Results & Review Screen
The screen is ordered summary → review → tag performance → history:
- Summary card showing:
  - A **Results** heading (focused on arrival), total score (`pointsEarned / maxPoints`) and percentage (at most two decimals), and a **Passed** / **Not passed** badge based on `settings.passingScore`.
  - Breakdown badges (Correct / Partial / Incorrect / Unanswered), listing only non-zero counts.
  - Actions: **Retry quiz** (primary, if `settings.allowRetry` is `true`; clears current draft while preserving `bestScore` in `localStorage`), **Study with flashcards**, and **Copy share link**. Leaving the quiz is the top bar's Exit control.
- **Review**: one collapsible card per question (`<details>`), open by default unless correct, with a status edge and badge, points, the prompt, the learner's answer, the expected answer (when `showCorrectAnswer: true` and the answer was not correct; ordering answers as a numbered list, matching answers as `left → right` pairs), and a labelled `explanation`. **Review missed only** filters the list.
- **Performance by tag**: earned/max points per question tag, weakest first.
- **Attempt history** (last 20) with JSON/CSV export. **Copy share link** encodes the attempt summary into the URL fragment (`#wqf-result=...`) for a read-only shared view.
- **Missed-question queue**: non-correct questions are persisted in `localStorage`, removed once answered correctly, and surfaced as a badge on the catalog card.
- **Study with flashcards**: opens the spaced-repetition flashcard mode for this quiz.
- **Shared results**: a share link encodes the attempt summary (scores plus per-question status, never answers) in the URL fragment; opening it renders a read-only shared result with a link to take the quiz.

---

## 2. Accessibility & Interaction Specs (All Question Types)

Every interactive control must be fully operable via **keyboard only**, follow semantic ARIA patterns, and maintain a visible `:focus-visible` ring.

Every question is a `<fieldset>` whose accessible name comes from its rendered prompt via `aria-labelledby` (rich prompts cannot live inside a `<legend>`).

| Question Type | Interaction & Keyboard Accessibility Specification |
| --- | --- |
| `single-choice` | Semantic `<fieldset>` with native `<input type="radio">` cards (arbitrary option count: 2, 3, 4, 5, ...). Arrow keys cycle options; `Space` selects. Rich content (code blocks, math, images) renders cleanly inside `<label>`. |
| `multi-select` | Semantic `<fieldset>` with native `<input type="checkbox">` cards. `Tab` + `Space` toggles individual choices. Displays hint text `"Select all that apply"`. |
| `true-false` | Two large pill/card radio buttons rendering `labels.true` and `labels.false` inside a `<fieldset>`. Arrow keys or `Tab` + `Space` to select. |
| `short-answer` | Labeled `<input type="text">` (`aria-label` / `<label>`) with `Enter` triggering **Check Answer** in `immediate` mode (when appropriate). Displays subtle normalization hint only if `caseSensitive` is `true`. |
| `long-answer` | Labeled `<textarea>` with live `aria-live="polite"` word counter when `minWords`/`maxWords` are configured. Self-assessment rubric checkboxes are standard keyboard-focusable `<input type="checkbox">` elements. |
| `ordering` | Each item card includes explicit keyboard-focusable **Move up (`↑`)** and **Move down (`↓`)** `<button>` controls with descriptive `aria-label` (e.g., `"Move 'Validate schema' up to position 2"`), plus pointer drag-and-drop with a visible handle, a FLIP slide animation when items swap (skipped under `prefers-reduced-motion`), and a live region announcing the new position (`"Moved to position 2 of 4"`). Never drag-and-drop only. |
| `matching` | Two-column card layout on wide screens: select a left card, then a right card (shuffled values plus distractors); each right value is used once, and each left card shows its pair index, the assigned value (or "Not matched"), and a clear button. Cards are native `<button>`s, so `Tab`/`Enter`/`Space` work and arrow keys move focus within a column. At `<= 640px` each left item gets a native `<select>` ("Choose a match") instead. |
| `terminal-output` | Terminal transcript in a monospace block (with a shell prompt) followed by radio output cards. Keyboard behavior matches `single-choice`. |
| `cloze` | Inline text inputs interleaved with the prompt text. Each input is labelled `Blank N`; `Arrow Up`/`Arrow Down` move between blanks while `Tab` leaves the question. |

**Keyboard model (all question types):**
- Focus starts on the first answer control when a question is shown.
- `Enter` on a focused option selects it (and toggles checkboxes); grading is always the explicit **Check answer** action.
- `Arrow Up` / `Arrow Down` move focus between options (or matching cards); `Tab` leaves the question.
- On `ordering`, `Arrow Up` / `Arrow Down` move focus between items and `Alt + Arrow Up` / `Alt + Arrow Down` move the focused item.
- On `matching`, activating a left card moves focus to the right column; choosing a match returns focus to the next unmatched left card.
- `Ctrl`/`Cmd + Enter` goes to the next question; `Shift + Enter` goes to the previous one.

Radio and checkbox controls are custom-drawn (not just accent-colored native inputs) with clear checked, focus-visible, hover, and disabled states. Radios are always round; checkboxes follow `--wqf-radius-control`. Interactive outlines use `--wqf-border-control` (at least 3:1 against the surface). Icons are inline SVGs (`aria-hidden`), always paired with a text label or an `aria-label`.

**Hover and press:** `:hover` styles apply only under `@media (any-hover: hover)`, so phones don't leave cards stuck in a hover state while desktops (including touchscreen laptops, which can report a coarse primary pointer) still get them. Every clickable surface (buttons, options, settings choices, navigator items, catalog cards) also has a pressed `:active` state and a `:focus-visible` ring. Every clickable element shows a pointer cursor (set once in `wqf-reset`); disabled controls show `not-allowed`. When the shown question changes (previous/next, navigator, layout switch), the new card scrolls into view.

**Breakpoints:** `480px` (compact buttons and spacing), `640px` (dialogs become bottom sheets, matching uses selects, catalog filters collapse), `1100px` (question panel becomes a sidebar).

---

## 3. Visual Design & CSS Theming Architecture

### 3.1 Cascade Layering & Class Isolation
All styles are scoped with `.wqf-` classes and structured with CSS `@layer` so user overrides predictably win without `!important`:

```css
@layer wqf-reset, wqf-tokens, wqf-base, wqf-components, wqf-theme, wqf-overrides;
```

- `wqf-reset` (`reset.css`): box-sizing, body margin, form-control font inheritance, and the `prefers-reduced-motion` rule.
- `wqf-tokens` (`tokens.css`): every `--wqf-*` custom property, each color defined once with `light-dark()`. `color-scheme` (set in `wqf-base` from `data-wqf-color-scheme`) picks the side, so `auto` follows the system and `light`/`dark` force a scheme.
- `wqf-base` (`base.css`): typography, page container, cards, form fields, focus rings, the skip link, the `data-wqf-status` mechanism, and rich content.
- `wqf-components` (`components/*.css`): `controls` (buttons, inputs, badges, tags, dialogs), `shell` (top bar, workspace, question panel, pagination, finish bar, intro), `question`, `results`, `catalog`, `flashcards`, and `player`.
- `wqf-theme` (`themes/*.css`): Preset overrides (`[data-wqf-theme="minimal"]`, `[data-wqf-theme="vibrant"]`).
- `wqf-overrides`: Site-level `customCss` from `quiz.config.json`, then any per-quiz `customCss` (each a path or an ordered array of paths), concatenated inside `@layer wqf-overrides`.

### 3.2 Core Design Tokens (`--wqf-*`)

| Category | Token | Default Light Value | Purpose |
| --- | --- | --- | --- |
| Surface | `--wqf-bg` | `#f8fafc` | Page background |
| Surface | `--wqf-surface` | `#ffffff` | Card / question container background |
| Surface | `--wqf-surface-muted` | `#f1f5f9` | Secondary panels, hints, explanation boxes |
| Border | `--wqf-border` | `#cbd5e1` | Decorative card borders and dividers |
| Border | `--wqf-border-control` | `#64748b` | Outlines of interactive controls (≥ 3:1) |
| Text | `--wqf-text` | `#0f172a` | Primary body text |
| Text | `--wqf-text-muted` | `#475569` | Secondary labels, metadata |
| Brand | `--wqf-accent` | `#2563eb` | Primary buttons, active borders, focus ring |
| Brand | `--wqf-accent-contrast` | `#ffffff` | Text on accent buttons |
| Brand | `--wqf-accent-tint` / `--wqf-accent-tint-strong` | 8% / 16% accent over surface | Hover and selected surfaces |
| Feedback | `--wqf-correct` | `#15803d` | Correct border/text |
| Feedback | `--wqf-correct-bg` | `#dcfce7` | Correct surface tint |
| Feedback | `--wqf-partial` | `#b45309` | Partial credit border/text |
| Feedback | `--wqf-partial-bg` | `#fef3c7` | Partial credit surface tint |
| Feedback | `--wqf-incorrect` | `#b91c1c` | Incorrect border/text |
| Feedback | `--wqf-incorrect-bg` | `#fee2e2` | Incorrect surface tint |
| Terminal | `--wqf-terminal-bg` / `-fg` / `-prompt` | `#0f172a` / `#e2e8f0` / `#4ade80` | Terminal transcript (same in both schemes) |
| Typography | `--wqf-font-sans` | `system-ui, -apple-system, sans-serif` | UI & prompt font |
| Typography | `--wqf-font-mono` | `ui-monospace, SFMono-Regular, monospace` | Inline code & code blocks |
| Typography | `--wqf-text-xs` … `--wqf-text-3xl` | `0.75rem` … `2.25rem` | Type scale (xs, sm, base, lg, xl, 2xl, 3xl) |
| Spacing | `--wqf-space-1` … `--wqf-space-8` | `0.25rem` … `3rem` | Spacing scale |
| Layout | `--wqf-width-page` | `72rem` | Page width (catalog, top bar, workspace) |
| Layout | `--wqf-width-reading` | `46rem` | Reading column for questions, intro, and results |
| Layout | `--wqf-page-padding` | `clamp(0.75rem, 4vw, 1.5rem)` | Page side padding |
| Layout | `--wqf-card-padding` | `clamp(1rem, 3vw, 1.5rem)` | Card padding |
| Layout | `--wqf-topbar-height` | `3.5rem` | Top bar height (sticky offsets) |
| Shape | `--wqf-radius-control` | `0.3rem` | Buttons, inputs, checkboxes |
| Shape | `--wqf-radius-md` | `0.5rem` | Option cards |
| Shape | `--wqf-radius-lg` | `0.75rem` | Main cards |
| Shape | `--wqf-radius-pill` | `999px` | Badges and tag chips |
| Shape | `--wqf-border-width-card` | `1px` | Card border width |
| Elevation | `--wqf-shadow-sm` | `0 1px 2px rgb(15 23 42 / 0.06)` | Subtle card elevation |
| Elevation | `--wqf-shadow-lg` | `0 20px 60px rgb(15 23 42 / 0.35)` | Dialogs and bottom sheets |

Dark values live in the same declarations (the second `light-dark()` argument); see `src/client/styles/tokens.css`.

### 3.3 Built-In Theme Presets
Every preset supports both **light** and **dark** modes:
1. **`default`**: Sharp-cornered, high-contrast academic cards with 2px borders and crisp blue accents. Option hover is a light accent tint; a selected option gets a stronger tint plus an accent edge, so hover never looks like selection.
2. **`minimal`**: Editorial typography, zero shadows, flat hairline borders, generous whitespace, monochrome accents, and a real muted surface for hints and answer keys.
3. **`vibrant`**: Rounded geometry, pink/purple accents and control borders, gradient catalog header and results summary, and lively option states.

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

- **Code Blocks (Shiki)**: Rendered in `<pre class="shiki ...">` with CSS variables (`--shiki-light`, `--shiki-dark`) switching automatically with color scheme; horizontal scroll (`overflow-x: auto`) on narrow screens plus a lightweight client-side **Copy** button placed in a toolbar above the block, so it never covers code.
- **Math (KaTeX)**: Self-hosted KaTeX CSS/fonts bundled in `dist/assets/katex/`. Display math (`$$...$$`) wraps in `.katex-display` with `overflow-x: auto` so wide equations never break mobile viewports.
- **Tables (GFM)**: Wrapped at build time (`src/content/tables.ts`) in `<div class="wqf-table-scroll">`, the only `div` class the sanitizer allows, so wide tables scroll horizontally instead of widening the page. Zebra striping and clear header borders.
- **Media (`<img>`, `<audio>`, `<video>`)**: Constrained to `max-width: 100%; height: auto; border-radius: var(--wqf-radius-md);`. `<audio>` and `<video>` render with native `controls` and avoid auto-play.
