# UX, Interaction & Theming Design

This document specifies the learner experience, accessibility requirements, feedback workflows, and CSS theming architecture for `web-quiz-framework`.

---

## 1. Core User Journeys

### 1.1 Multi-Quiz Index / Catalog (`index.html`)
- **Purpose**: Serves as the landing page listing all built quizzes.
- **Header**: logo, site title and description, and a **Settings** button (shared with the quiz runner) that opens the settings dialog with appearance (`Auto` / `Light` / `Dark`, persisted in `localStorage`), the default feedback mode applied to newly started quizzes, **Back up progress** / **Restore from backup** buttons, and a confirmed **Clear all local data** action. On phones the title and description wrap below the logo and Settings button.
- **Controls**:
  - Instant search box filtering by title, description, or tags.
  - A **progress bar** under the catalog title and description (`catalogProgress`, on by default): the M3 linear track with a muted label such as "1 of 3 quizzes completed" (or "passed" with `"catalogProgress": "passed"`). The bar is `aria-hidden`; the label carries the information. It appears once the learner has started any quiz, only on sites with more than one quiz, and counts every quiz regardless of search and filters.
  - Category, difficulty (`beginner` / `intermediate` / `advanced`), and tag selects, then one select per custom filter (`catalogFilters`, labeled by the config, with an "All" choice), shown inline beside the search on wide screens. At `<= 640px` a **Filters** button (with a count of enabled filters, `aria-expanded`) sits beside the search and opens the selects below as a compact two-column panel. A status row below shows the result count and each enabled filter as a removable chip (plus **Clear all**).
- **Quiz Cards**:
  - The whole card is one link (the title link is stretched over the card), so there is a single tab stop per quiz. The description is clamped to three lines.
  - A metadata line (`·`-separated: question count, estimated minutes, capitalized difficulty, category, and custom filter values as "Grade: 5, 6") and outlined tag chips.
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
  - **Saved data**: **Back up progress** (downloads a JSON file of this site's saved data) and **Restore from backup** (opens a file picker; an invalid file shows a reason in a `role="status"` line, a valid one asks for confirmation, writes, and reloads), then confirmed **Clear this quiz's data** and **Clear all local data** actions.
- **Intro Screen**: When `quiz.intro` exists, the quiz opens on a dedicated intro card (title, metadata, rich intro content). It shows **Start quiz**, or **Resume quiz** plus **Start over** when there is saved progress, and a **Study with flashcards** button. Quizzes without an intro open straight into answering; a completed attempt opens on the results screen.
- **Integrity mode** (`settings.integrity`): the quiz always opens on the intro screen, which shows an **Integrity mode** panel (amber accent border, `h2`) listing what is monitored: leaving the page, the warn or submit rule with its count, full screen, and copying (recorded, or blocked and recorded). The flashcards button is hidden until the attempt is completed. With `fullscreen`, **Start quiz** asks for full screen (browsers allow it only from a click). While answering, leaving shows a modal **You left the quiz** with the count so far, the leaves left before automatic submission (in bold, `"submit"` only), and one autofocused button, **Return to the quiz** (or **Return to full screen**). Reaching the limit submits without the self-review stage, like running out of time. The results screen adds an **Integrity log** card (leaves, full-screen exits, copy attempts, then each event with its time and question number), and a shared result shows the counts in one line.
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

**Keyboard model (all question types):** every step from the intro to the results takes one key or one combination, never a hunt with `Tab`.

| Keys | Action |
| --- | --- |
| `Ctrl`/`Cmd + Enter` | The screen's main action, the same as its highlighted button: **Start**; on a question **Check answer** (when an answer is given), then **Next**, or **Finish** on the last question; **Finish anyway** in the confirmation; **Show answer** on a flashcard; **Finish** after self-review. For a long answer: show the sample answer, then confirm the self-assessment. With no answer given, it moves on (skips). |
| `Shift + Enter` | Previous question. In a multi-line text box `Shift + Enter` is a line break, so there it is `Ctrl`/`Cmd + Shift + Enter`. |
| `1`–`9` | Choose that option (toggle it on `multi-select`), tick that rubric criterion, or pick that self-assessment rating. Outside text boxes only, where digits are text. |
| `Arrow Up` / `Arrow Down` | Move focus between options, matching cards, cloze blanks, or rubric criteria; `Tab` leaves the question. |
| `Alt + Arrow Up` / `Alt + Arrow Down` | Move the focused `ordering` item. |
| `Enter` | On a focused option: select it (never grades). In a short-answer box: check. |
| `Space` | Flashcards: show the answer; then `1`–`4` rate the card. |
| `?` | The keyboard shortcuts list (also under Settings → Keyboard shortcuts). |
| `Escape` | Close a dialog. |

- Focus starts on the first answer control when a question is shown, moves to the feedback after checking, and to the first rubric criterion or rating when a long answer's self-assessment is revealed.
- On `matching`, activating a left card moves focus to the right column; choosing a match returns focus to the next unmatched left card.
- `Ctrl` is `⌘` on Apple devices; the shortcuts list shows the right one, and key names are translated (`Strg`, `Maj`, …).
- Buttons announce their shortcut with `aria-keyshortcuts`. The intro shows "Press ? for keyboard shortcuts" on devices with a fine pointer (a mouse or trackpad implies a keyboard is likely).
- Implementation: `src/client/components/quiz/keyboard.ts`. Buttons a shortcut presses carry `data-wqf-key="primary"` or `"check"`, so the shortcut always does what the visible button does. `tests/e2e/keyboard.spec.ts` answers every question type from the intro to the results without a click.

Radio and checkbox controls are custom-drawn (not just accent-colored native inputs) with clear checked, focus-visible, hover, and disabled states. Radios are always round; checkboxes follow `--wqf-radius-control`. Interactive outlines use `--wqf-border-control` (at least 3:1 against the surface). Icons are inline SVGs (`aria-hidden`), always paired with a text label or an `aria-label`.

**Hover and press:** `:hover` styles apply only under `@media (any-hover: hover)`, so phones don't leave cards stuck in a hover state while desktops (including touchscreen laptops, which can report a coarse primary pointer) still get them. Every clickable surface (buttons, options, settings choices, navigator items, catalog cards) also has a pressed `:active` state and a `:focus-visible` ring. Pressed rules come after the hover rules in each stylesheet, so pressing shows while the pointer is still over the control. A state layer is the content color mixed into the fill (8% hover, 10% focus, 12–16% pressed), as Material 3 specifies; in the `default` theme buttons also square their corners while pressed (pill to 12px) and spring back on release. On a catalog card the whole card is the link, so its hover, focus, and press show on the **Start quiz** pill. In the `default` theme a selected option, settings choice, matching card, or pressed toggle is shown by its tonal fill and bold label only; an outline always means keyboard focus. Every clickable element shows a pointer cursor (set once in `wqf-reset`); disabled controls show `not-allowed`.

**Selects:** every theme draws the select chevron itself (in `--wqf-text-muted`, mirrored for right-to-left pages). In browsers that support `appearance: base-select` the open list is styled too, as a Material menu: a `--wqf-surface-container` panel with rounded items, a state layer on hover, the chosen item in the tonal colors with a check mark, and a short entrance animation (none with reduced motion). Other browsers show their native list. When the shown question changes (previous/next, navigator, layout switch), the new card scrolls into view.

**Breakpoints:** `480px` (compact buttons and spacing), `640px` (dialogs become bottom sheets, matching uses selects, catalog filters collapse), `1100px` (question panel becomes a sidebar).

**Language and direction:** pages carry `<html lang>` and `dir` from the site `locale`. Every stylesheet uses logical properties (`margin-inline-start`, `border-inline-start`, `text-align: start`), so a right-to-left page mirrors the whole layout: the question panel, accent borders, pagination order, and the previous/next arrows (`.wqf-icon--arrow-left`/`-right` flip under `[dir="rtl"]`). Code, `kbd`, `samp`, and KaTeX stay left to right (`direction: ltr; unicode-bidi: isolate`). All visible UI text, including difficulty names and screen-reader announcements, comes from the message catalogue. A quiz with its own `lang` marks its text (title, description, rich content, text inputs, matching choices, and catalog card title and description) with that `lang` and `dir`, so an English quiz reads left to right inside a right-to-left page; the interface around it keeps the page's direction.

**Checked automatically:** `tests/e2e/a11y.spec.ts` runs axe (WCAG 2.1 A/AA) on the main screens in light and dark; `npm run test:visual` compares screenshots of them against local baselines.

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
- `wqf-theme` (`themes/*.css`): Preset overrides (`[data-wqf-theme="minimal"]`, `[data-wqf-theme="vibrant"]`, `[data-wqf-theme="classic"]`).
- `wqf-overrides`: Site-level `customCss` from `quiz.config.json`, then any per-quiz `customCss` (each a path or an ordered array of paths), concatenated inside `@layer wqf-overrides`.

### 3.2 Core Design Tokens (`--wqf-*`)

| Category | Token | Default Light Value | Purpose |
| --- | --- | --- | --- |
| Surface | `--wqf-bg` | `#eef3fb` | Tonal page canvas |
| Surface | `--wqf-surface` | `#ffffff` | Card / question container background |
| Surface | `--wqf-surface-container` | `#e6ecf7` | Connected option tiles, code toolbar, and navigator chips |
| Surface | `--wqf-surface-muted` | `#dce3f1` | Hover wells, answer keys, and explanation containers |
| Border | `--wqf-border` | `#cbd2df` | Dividers and subtle component borders |
| Border | `--wqf-border-control` | `#6e7582` | Outlines of interactive controls (≥ 3:1) |
| Text | `--wqf-text` | `#1a1c1e` | Primary body text |
| Text | `--wqf-text-muted` | `#44474f` | Secondary labels, metadata |
| Brand | `--wqf-accent` | `#0b57d0` | Primary buttons, active borders, focus ring |
| Brand | `--wqf-accent-contrast` | `#ffffff` | Text on accent buttons |
| Brand | `--wqf-tonal-bg` / `--wqf-tonal-fg` | `#d3e3fd` / `#041e49` | M3 tonal secondary buttons, selected option containers, and answered navigator tiles |
| Tertiary | `--wqf-tertiary-bg` / `--wqf-tertiary-fg` | `#cce8e7` / `#002020` | Complementary M3 tonal pair |
| Brand | `--wqf-accent-tint` / `--wqf-accent-tint-strong` | 8% / 14% accent over surface | Hover and active state layers |
| Feedback | `--wqf-correct` | `#146c2e` | Correct border/text |
| Feedback | `--wqf-correct-bg` | `#c4eed0` | Correct surface tint |
| Feedback | `--wqf-partial` | `#945700` | Partial credit border/text |
| Feedback | `--wqf-partial-bg` | `#ffefd4` | Partial credit surface tint |
| Feedback | `--wqf-incorrect` | `#b3261e` | Incorrect border/text |
| Feedback | `--wqf-incorrect-bg` | `#f9dedc` | Incorrect surface tint |
| Terminal | `--wqf-terminal-bg` / `-fg` / `-prompt` | `#131314` / `#e3e3e3` / `#6dd58c` | Terminal transcript (same in both schemes) |
| Typography | `--wqf-font-brand` | `"Google Sans Flex Variable", …, system-ui, sans-serif` | Display face (headings) |
| Typography | `--wqf-font-sans` | `"Roboto Flex Variable", …, system-ui, sans-serif` | UI & prompt font |
| Typography | `--wqf-font-heading` | `var(--wqf-font-brand)` | Headings (`h1`–`h6` in the app) |
| Typography | `--wqf-font-mono` | `ui-monospace, SFMono-Regular, monospace` | Inline code & code blocks |
| Typography | `--wqf-text-xs` … `--wqf-text-3xl` | `0.75rem` … `2.25rem` | Type scale (xs, sm, base, lg, xl, 2xl, 3xl) |
| Spacing | `--wqf-space-1` … `--wqf-space-8` | `0.25rem` … `3rem` | Spacing scale |
| Layout | `--wqf-width-page` | `72rem` | Page width (catalog, top bar, workspace) |
| Layout | `--wqf-width-reading` | `46rem` | Reading column for questions, intro, and results |
| Layout | `--wqf-page-padding` | `clamp(0.75rem, 4vw, 1.5rem)` | Page side padding |
| Layout | `--wqf-card-padding` | `clamp(1rem, 3vw, 1.5rem)` | Card padding |
| Layout | `--wqf-topbar-height` | `3.5rem` | Top bar height (sticky offsets) |
| Shape | `--wqf-radius-control` | `0.125rem` | Checkboxes (`2px` M3 container), inline code, cloze tops |
| Shape | `--wqf-radius-chip` | `0.5rem` | Compact chips (`8px`) |
| Shape | `--wqf-radius-md` | `0.75rem` | Fields and navigator tiles (`12px`) |
| Shape | `--wqf-radius-lg` | `1.25rem` | M3 Expressive cards and sidebars (`20px`) |
| Shape | `--wqf-radius-xl` | `1.75rem` | Intro, results summary, dialogs, and bottom sheets (`28px`) |
| Shape | `--wqf-radius-button` | `9999px` | Pill action buttons |
| Shape | `--wqf-radius-pill` | `9999px` | Badges, progress tracks, search pills |
| Shape | `--wqf-border-width-card` | `1px` (`0px` in `default`) | Card border width |
| Elevation & Motion | `--wqf-shadow-sm` / `-md` / `-lg`, `--wqf-ease-standard` / `--wqf-ease-spatial-fast` / `--wqf-ease-expressive`, `--wqf-duration` | M3 elevation levels 1–3; `150ms` M3 Expressive Effects & Spatial curves | Borderless card elevation, subtle transitions, and dialogs |

The color roles follow `--wqf-accent`: in browsers with CSS relative colors, `tokens.css` computes the tonal and tertiary pairs, the background and surface containers, the borders, the muted text, and `--wqf-accent-contrast` from it, keeping each role's M3 tone (OKLCH lightness) and taking the accent's hue (tertiary is 66° away). Chroma is capped at the baseline palette's, and scales with the accent's own, so a gray accent gives gray roles. The hex values in this table are the baseline the formulas reproduce, and what older browsers use.

The `default` and `vibrant` themes use Google Sans Flex and Roboto Flex (both OFL, variable, Latin and Latin Extended), bundled from `@fontsource-variable`. The build copies them only when a page uses one of those themes and the site's `fonts` config does not replace that role; `minimal` and `classic` use system fonts. Other scripts (Arabic, Cyrillic, CJK) fall back to the system fonts in the same token.

Dark values live in the same declarations (the second `light-dark()` argument); see `src/client/styles/tokens.css`.

### 3.3 Built-In Theme Presets
Every preset supports both **light** and **dark** modes:
1. **`default`**: Custom web theme based on [Material 3 Expressive](https://m3.material.io/). It uses tonal surfaces, segmented option groups, pill actions, and larger `--wqf-radius-lg` (28px) and `--wqf-radius-xl` (32px) corners. Selected quiz options use rounded corners, tonal fill, an accent border, and native checkbox or radio state. The shape follows selection, with a brief transition that respects reduced motion. Catalog covers use a wide illustration panel above the title and preserve the authored image proportions. Flashcards use a rounded study surface with an inset answer panel and place keyboard focus on the newly revealed answer or next card.
2. **`minimal`**: Editorial typography, zero shadows, flat hairline borders, generous whitespace, monochrome accents, and a real muted surface for hints and answer keys.
3. **`vibrant`**: Rounded geometry, pink/purple accents and control borders, gradient catalog header and results summary, and lively option states.
4. **`classic`**: Preserves the original sharp-cornered, high-contrast academic design with 2px card borders, flat shadows, Slate/Blue accents, and a 4px left accent edge on selected options.

### 3.4 Customizing via `quiz.config.json`
Site authors can configure global theme defaults, a dynamic Material Design 3 seed color (`themeSeed`, e.g. `"#6750A4"`), and custom stylesheets (`customCss` accepts one path or an ordered array). When `theme` is `"default"`, `themeSeed` generates a full light/dark M3 tonal palette at build time with zero client runtime cost. A quiz can override the site with `settings.theme` (where `"default"` inherits the site theme), `settings.themeSeed`, and `settings.colorScheme`:

```json
{
  "title": "Engineering Assessments",
  "quizzesDir": "./quizzes",
  "outDir": "./dist",
  "theme": "default",
  "themeSeed": "#6750A4",
  "colorScheme": "auto",
  "customCss": "./styles/brand.css"
}
```

---

## 4. Rich Content Rendering Rules

- **Code Blocks (Shiki)**: Rendered in `<pre class="shiki ...">` with CSS variables (`--shiki-light`, `--shiki-dark`) switching automatically with color scheme; horizontal scroll (`overflow-x: auto`) on narrow screens plus a lightweight client-side **Copy** button placed in a toolbar above the block, so it never covers code.
- **Math (KaTeX)**: Self-hosted KaTeX CSS/fonts bundled in `dist/assets/katex/`. Each `<math>` gets a plain-text `aria-label` at build time (its text for flat formulas such as `1,000`, its TeX source otherwise), because browsers leave MathML out of a control's name: without it, options that differ only in math would share one accessible name. Display math (`$$...$$`) wraps in `.katex-display` with `overflow-x: auto` so wide equations never break mobile viewports.
- **Tables (GFM)**: Wrapped at build time (`src/content/tables.ts`) in `<div class="wqf-table-scroll">`, the only `div` class the sanitizer allows, so wide tables scroll horizontally instead of widening the page. Zebra striping and clear header borders.
- **Media (`<img>`, `<audio>`, `<video>`)**: Constrained to `max-width: 100%; height: auto; border-radius: var(--wqf-radius-md);`. `<audio>` and `<video>` render with native `controls` and avoid auto-play.
