# Quiz Schema & Authoring Specification (`schemaVersion: "1.0"`)

Both `.json` and `.md` quiz files compile into one canonical, Zod-validated **`QuizDocument`** (`schemaVersion: "1.0"`). Every validation rule and grading invariant described here applies identically regardless of authoring format.

---

## 1. Top-Level `QuizDocument` (Canonical JSON)

| Field | Type | Required | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `$schema` | `string` | No | — | Optional JSON Schema reference (e.g., `"../schemas/quiz.schema.json"`). |
| `schemaVersion` | `"1.0"` | **Yes** | — | Must equal `"1.0"`. |
| `id` | `string` | **Yes** | — | Unique identifier: `^[a-z0-9]+(?:-[a-z0-9]+)*$` (kebab-case). |
| `slug` | `string` | No | Derived from `id` | URL slug for `quizzes/<slug>/`. Must match `^[a-z0-9]+(?:-[a-z0-9]+)*$`. |
| `title` | `string` | **Yes** | — | Non-empty display title. |
| `description` | `string` | No | `""` | Short summary shown on catalog cards and quiz header. |
| `lang` | `string` | No | `undefined` | Language of the quiz's text as a BCP 47 tag (`"en"`, `"ar"`, `"pt-BR"`), for a quiz written in another language than the site's `locale`. The quiz's title, description, prompts, options, explanations, and text answers get this `lang` and its direction (`rtl` for Arabic, Hebrew, Persian, and other right-to-left languages), so an English quiz on an Arabic site reads left to right and screen readers use the right voice. Buttons and labels keep the site's language and direction. |
| `cover` | `{ src: string, alt: string }` | No | `undefined` | Catalog card image. Provide a path relative to the quiz file or an HTTP(S) URL allowed by the site's external resources policy. Use empty alt text for decorative images. |
| `intro` | `string` | No | `undefined` | Optional rich Markdown introductory passage shown before starting/above questions. |
| `customCss` | `string \| string[]` | No | `undefined` | Optional extra stylesheet(s) for this quiz only (paths relative to the quiz file). Loaded on the quiz page, not the catalog card. |
| `socialImage` | `string` | No | `undefined` | PNG, JPG, or WebP link-preview image for this quiz's page only. Path relative to the quiz file; must resolve inside `quizzesDir`. Overrides the site's `socialImage` on the quiz page; when unset, the site image is used. Needs `siteUrl` (`W_SOCIAL_IMAGE_NO_SITE_URL` warns, once per file, when missing). |
| `category` | `string` | No | `undefined` | Grouping label for catalog filtering (e.g., `"Programming"`). |
| `difficulty` | `"beginner" \| "intermediate" \| "advanced"` | No | `undefined` | Optional catalog badge and filter value. |
| `tags` | `string[]` | No | `[]` | Lowercase/display tags for catalog search and filtering. |
| `filters` | `Record<string, string \| number \| (string \| number)[]>` | No | `undefined` | Values for the site's custom catalog filters (`catalogFilters` in `quiz.config.json`), e.g. `{ "grade": "7" }` or `{ "grade": [7, 8] }`. Keys are lowercase (`^[a-z][a-z0-9-]*$`); numbers become text, and one value becomes a one-item list (`{ "grade": ["7"] }`). The build rejects keys the config doesn't declare (`E_UNKNOWN_FILTER`) and values outside a declared `values` list (`E_UNKNOWN_FILTER_VALUE`). |
| `author` | `string` | No | `undefined` | Author attribution shown in catalog/quiz footer. |
| `estimatedMinutes` | `number` | No | `undefined` | Positive integer hint for estimated completion time. |
| `settings` | `QuizSettings` | No | `{}` (defaults below) | Behavioral and presentation options. |
| `questions` | `Question[]` | **Yes** | — | Non-empty array (`>= 1` question). All `question.id` values must be unique within the quiz. |

---

## 2. `QuizSettings`

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `defaultFeedbackMode` | `"immediate" \| "deferred"` | `"immediate"` | Initial grading feedback mode when opening the quiz. |
| `allowFeedbackModeToggle` | `boolean` | `true` | Whether the learner can switch between immediate and deferred feedback in the UI. |
| `shuffleQuestions` | `boolean` | `false` | Deterministically shuffle question order per attempt (seeded, persisted with the attempt, re-drawn on retry). |
| `shuffleOptions` | `boolean` | `false` | Shuffle choices for `single-choice` and `multi-select` per attempt (note: `ordering` items and `matching` right-side values are always presented shuffled). |
| `passingScore` | `number` | `70` | Percentage (`0`–`100`) required to mark the attempt as passed. |
| `showCorrectAnswer` | `boolean` | `true` | Whether to reveal the correct answer alongside feedback/review. |
| `allowRetry` | `boolean` | `true` | Whether the learner can restart/retry the quiz after completion. |
| `layout` | `"paginated" \| "scroll"` | `"paginated"` | One question at a time (`"paginated"`) or single scrollable page (`"scroll"`). |
| `theme` | `"default" \| "minimal" \| "vibrant" \| "classic"` | `"default"` | Per-quiz theme override. `"default"` means "inherit the site `theme`", so a quiz cannot force the `default` preset on a site configured with another one. |
| `themeSeed` | `string` (`#RRGGBB`) | `undefined` | Optional per-quiz Material Design 3 seed color (falls back to site `themeSeed`; applies when resolved theme is `"default"`). |
| `colorScheme` | `"auto" \| "light" \| "dark"` | `undefined` | Optional per-quiz appearance override (falls back to site config). |
| `timeLimitSeconds` | `number` | `undefined` | Optional whole-quiz countdown (exam mode); the attempt auto-submits at zero. |
| `pools` | `Record<string, number>` | `{}` | Questions drawn per named pool each attempt (default `1` for each named pool). Each key must be the `pool` of at least one question. |
| `integrity` | `object` | `undefined` | Opt-in integrity mode (see below). Omit it to turn the mode off. |
| `password` | `object` | `undefined` | Optional per-quiz password gate (see below). Omit it to leave the quiz open. |

`integrity` fields (each optional; `{}` turns the mode on with these defaults):

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `focusLoss` | `"log" \| "warn" \| "submit"` | `"warn"` | On leaving the page (tab hidden, window blurred, or full screen exited): only record it, warn, or warn and submit at `maxFocusLoss`. |
| `maxFocusLoss` | `integer >= 1` | `3` | With `"submit"`, the leave that submits the attempt. |
| `fullscreen` | `boolean` | `false` | Ask for full screen when the quiz starts; leaving it counts as a leave. |
| `blockCopy` | `boolean` | `false` | Stop copying question text (copying is recorded either way). Pasting is never blocked. |

Integrity mode is a deterrent, not security: a static quiz page contains its answer key. See GUIDE.md §6.2.

In Markdown, set it in the frontmatter:

```yaml
settings:
  integrity:
    focusLoss: submit
    maxFocusLoss: 2
    fullscreen: true
```

`password` fields:

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `secret` | `string` | **Yes** | The password, minimum length 1. Stored as plain text in the compiled page's answer key — never in the public part the learner sees. |
| `message` | `string` | `undefined` | Optional plain text shown above the password field, overriding the bundled `password.message` catalogue text. |

The secret is not security: a static quiz page embeds its answer key alongside the public quiz, so the password deters casual access only. See GUIDE.md §6.3.

In Markdown, set it in the frontmatter:

```yaml
settings:
  password:
    secret: kata-sandi-guweh
    message: "enter the password here! (kata-sandi-guweh)"
```

---

## 3. Common `BaseQuestion` Fields

Every question object shares these base properties:

| Field | Type | Required | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `string` | **Yes** | — | Unique within the quiz (`^[a-zA-Z0-9_-]+$`). |
| `type` | `QuestionType` | **Yes** | — | One of the question types below. |
| `title` | `string` | No | `undefined` | Optional short heading (used primarily when converting to/from Markdown `## Title`). |
| `prompt` | `string` | **Yes** | — | Non-empty rich Markdown string (supports GFM, code blocks, LaTeX math, relative media). |
| `points` | `number` | No | `1` | Positive number (`> 0`). |
| `hint` | `string` | No | `undefined` | Optional rich Markdown hint revealable before checking. |
| `explanation` | `string` | No | `undefined` | Optional rich Markdown rationale shown after grading. |
| `tags` | `string[]` | No | `[]` | Optional question-level topic tags. |
| `pool` | `string` | No | `undefined` | Optional pool name; each attempt draws `settings.pools[pool]` of its members. |

---

## 4. Question Types (v1)

### 4.1 `single-choice`
Graded single-selection MCQ with variable option count (3, 4, 5, or any count `>= 2`).

- **Fields**:
  - `options`: `{ id: string; text: string }[]` — Minimum **2** options (no upper cap). Option `id`s must be unique within the question. `text` supports rich inline/block Markdown.
  - `correctOptionId`: `string` — Must match one `id` in `options`.
- **Grading**:
  - Exact match: `selectedOptionId === correctOptionId ? points : 0`.

```json
{
  "id": "q1",
  "type": "single-choice",
  "prompt": "Which HTTP status code indicates **Created**?",
  "points": 1,
  "options": [
    { "id": "a", "text": "`200 OK`" },
    { "id": "b", "text": "`201 Created`" },
    { "id": "c", "text": "`202 Accepted`" },
    { "id": "d", "text": "`204 No Content`" },
    { "id": "e", "text": "`301 Moved Permanently`" }
  ],
  "correctOptionId": "b",
  "explanation": "`201 Created` confirms the request succeeded and led to a new resource."
}
```

---

### 4.2 `multi-select`
Multiple-choice question with 1 or more correct answers and configurable `exact` or `partial` credit.

- **Fields**:
  - `options`: `{ id: string; text: string }[]` — Minimum **2** options (variable count, no upper cap). Unique `id`s.
  - `correctOptionIds`: `string[]` — Non-empty array of unique IDs; every ID must exist in `options`.
  - `scoring`: `"exact" | "partial"` (default `"exact"`).
- **Grading**:
  - Let $C$ = set of `correctOptionIds`, $S$ = set of selected option IDs.
  - If `scoring === "exact"`: full `points` iff $S = C$, otherwise `0`.
  - If `scoring === "partial"`:
    $$\text{score} = \max\!\left(0,\; \frac{|S \cap C| - |S \setminus C|}{|C|}\right) \times \text{points}$$
    (Selecting wrong options subtracts proportionally so selecting all options yields `0`.)

```json
{
  "id": "q2",
  "type": "multi-select",
  "prompt": "Select all **primitive** types in JavaScript.",
  "points": 2,
  "scoring": "partial",
  "options": [
    { "id": "a", "text": "`string`" },
    { "id": "b", "text": "`array`" },
    { "id": "c", "text": "`symbol`" },
    { "id": "d", "text": "`bigint`" }
  ],
  "correctOptionIds": ["a", "c", "d"]
}
```

---

### 4.3 `true-false`
Boolean assertion with optional localized or domain-specific display labels.

- **Fields**:
  - `correctAnswer`: `boolean`
  - `labels`: `{ true: string; false: string }` (optional, defaults to `{ "true": "True", "false": "False" }`).
- **Grading**:
  - Exact match: `selectedBoolean === correctAnswer ? points : 0`.

```json
{
  "id": "q3",
  "type": "true-false",
  "prompt": "In TypeScript, `unknown` is assignable to `string` without narrowing.",
  "points": 1,
  "correctAnswer": false,
  "labels": { "true": "True", "false": "False" }
}
```

---

### 4.4 `short-answer`
Free-text single-line input validated against accepted strings and/or a regular expression.

- **Fields**:
  - `acceptedAnswers`: `string[]` — Array of non-empty accepted answers (at least 1 required unless `regexPattern` is provided).
  - `regexPattern`: `string` (optional) — Valid JS `RegExp` source string compiled at validation time (invalid regex fails schema validation with `E_INVALID_REGEX`). Patterns that can backtrack catastrophically and freeze the learner's browser fail with `E_UNSAFE_REGEX`: longer than 200 characters, a repeated group that itself contains a repeat or alternatives (`(a+)+`, `(\w+\s?)*`, `(a|aa)+`), backreferences (`\1`, `\k<name>`), a repeat count above 100 (`a{1000}`), or more than 3 unbounded repeats (`*`, `+`, `{n,}`), more than 3 variable repeats in total (`*`, `+`, `?`, `{n,m}` with n<m; flat sequences like `a?a?a?` backtrack exponentially), or more than 3 groups containing alternatives. Groups repeated a fixed number of times (`(ab){3}`), optional groups (`(-[a-z]+)?`), and alternatives that aren't repeated (`^(yes|no)$`) are fine.
  - `caseSensitive`: `boolean` (default `false`).
  - `trimWhitespace`: `boolean` (default `true`).
  - `normalizeWhitespace`: `boolean` (default `true` — collapses internal runs of whitespace to a single space).
  - `placeholder`: `string` (optional).
- **Normalization & Grading**:
  - Input $x$ is optionally trimmed and whitespace-collapsed, then lowercased if `caseSensitive === false`.
  - Each `acceptedAnswers` entry undergoes the exact same normalization.
  - Matches if normalized $x$ equals any normalized accepted answer, OR matches `new RegExp(regexPattern, caseSensitive ? "" : "i")` (tested on trimmed/normalized input).
  - The regex is only tested on normalized answers of at most 500 characters (`MAX_REGEX_INPUT_LENGTH`); a longer answer can still match an accepted answer, but never the regex.
  - The regex matches **anywhere** in the answer (`RegExp.test`), so `443` also accepts `14435`. Anchor patterns with `^...$` to require a full match (e.g. `^(443|https)$`); `wqf validate` warns `W_UNANCHORED_REGEX` otherwise.
  - Score: `matched ? points : 0`.

```json
{
  "id": "q4",
  "type": "short-answer",
  "prompt": "Which HTTP header specifies the media type of the request body?",
  "points": 1,
  "acceptedAnswers": ["Content-Type", "content type"],
  "caseSensitive": false,
  "trimWhitespace": true,
  "normalizeWhitespace": true
}
```

---

### 4.5 `long-answer`
Open-ended written response graded entirely client-side via either interactive **rubric self-assessment** or automated **keyword matching**.

- **Fields**:
  - `gradingMode`: `"self-assessment" | "keyword"` (default `"self-assessment"`).
  - `sampleAnswer`: `string` (required when `gradingMode === "self-assessment"`, optional for `"keyword"`) — Rich Markdown model response shown after submission / during self-review.
  - `rubric`: `{ id: string; criterion: string; points: number }[]` (optional; used in `"self-assessment"` mode). Every `rubric[].points` must be `> 0`, and `sum(rubric[].points)` must equal `question.points`.
  - `keywords`: `{ term: string; weight?: number; caseSensitive?: boolean }[]` (required and non-empty when `gradingMode === "keyword"`). `weight` defaults to `1` (`> 0`); `caseSensitive` defaults to `false`.
  - `minWords`: `number` (optional, integer `>= 0`).
  - `maxWords`: `number` (optional, integer `>= minWords`).
  - `placeholder`: `string` (optional).
- **Grading**:
  - **`"self-assessment"` mode**:
    - If `rubric` is provided: learner reviews `sampleAnswer` and checks each met rubric criterion; score = $\sum_{\text{checked}} \text{criterion.points}$.
    - If `rubric` is omitted: learner reviews `sampleAnswer` and chooses **Met expectations** (`points`), **Partially met** (`points * 0.5`), or **Not met** (`0`).
    - Until self-assessment is confirmed (and assuming `minWords` / `maxWords` validation passes if configured), the question is marked `"needs-self-review"`.
  - **`"keyword"` mode**:
    - Checks each keyword `term` against the response text (respecting `caseSensitive`, default `false`, using whole-word or phrase boundary matching).
    - Score = $\frac{\sum_{\text{matched}} w_i}{\sum_{\text{all}} w_i} \times \text{points}$.

```json
{
  "id": "q5",
  "type": "long-answer",
  "prompt": "Explain why building Markdown and syntax highlighting at build time improves static quiz performance.",
  "points": 4,
  "gradingMode": "self-assessment",
  "minWords": 15,
  "sampleAnswer": "Compiling Markdown, KaTeX, and Shiki during the build eliminates heavy client-side parser bundles, prevents runtime layout shifts, and guarantees HTML sanitization happens once before deployment.",
  "rubric": [
    { "id": "r1", "criterion": "Mentions smaller client bundle / zero runtime parser", "points": 2 },
    { "id": "r2", "criterion": "Mentions faster rendering or build-time sanitization", "points": 2 }
  ]
}
```

---

### 4.6 `ordering`
Arrange a list of items into the correct sequence.

- **Fields**:
  - `items`: `{ id: string; text: string }[]` — Minimum **2** items with unique `id`s. In the canonical schema, `items` are written in the canonical correct order unless `correctOrder` is explicitly provided.
  - `correctOrder`: `string[]` (optional) — Permutation of all `items[].id`s. Defaults to `items.map(i => i.id)`.
  - `scoring`: `"exact" | "partial"` (default `"exact"`).
- **Presentation Invariant**:
  - The engine deterministically shuffles initial presentation order and guarantees the initial order is **not** equal to `correctOrder` whenever `items.length >= 2`.
- **Grading**:
  - Let $n = \text{correctOrder.length}$, and $m =$ count of indices $i \in [0, n)$ where `userOrder[i] === correctOrder[i]`.
  - If `scoring === "exact"`: `m === n ? points : 0`.
  - If `scoring === "partial"`: `(m / n) * points`.

```json
{
  "id": "q6",
  "type": "ordering",
  "prompt": "Order the `web-quiz-framework` build pipeline stages from first to last.",
  "points": 3,
  "scoring": "partial",
  "items": [
    { "id": "parse", "text": "Parse `.json` or `.md` source files" },
    { "id": "validate", "text": "Validate against Zod canonical schema" },
    { "id": "compile", "text": "Compile rich content and sanitize HTML" },
    { "id": "emit", "text": "Emit static HTML and client bundles to `dist/`" }
  ]
}
```

---

### 4.7 `matching`
Match each left-side prompt to its corresponding right-side value.

- **Fields**:
  - `pairs`: `{ id: string; left: string; right: string }[]` — Minimum **2** pairs with unique `id`s.
  - `distractors`: `string[]` (optional, default `[]`) — Extra right-side options that do not match any `left` item.
  - `scoring`: `"exact" | "partial"` (default `"exact"`).
- **Presentation Invariant**:
  - Right-side values (`pairs[].right` + `distractors`) are deterministically shuffled independently from the left column.
- **Grading**:
  - A pair `p` is correct iff the user's selected right value for `p.id` equals `p.right` (specifically, mapped by right-option identity/value so duplicate-free values match cleanly; validator enforces unique `right` labels across `pairs` and `distractors`).
  - Let $n = \text{pairs.length}$, and $m =$ count of correctly matched pairs.
  - If `scoring === "exact"`: `m === n ? points : 0`.
  - If `scoring === "partial"`: `(m / n) * points`.

```json
{
  "id": "q7",
  "type": "matching",
  "prompt": "Match each CLI command to its primary responsibility.",
  "points": 3,
  "scoring": "partial",
  "pairs": [
    { "id": "p1", "left": "`wqf validate`", "right": "Checks schema compliance with line/column errors" },
    { "id": "p2", "left": "`wqf convert`", "right": "Translates between `.md` and `.json`" },
    { "id": "p3", "left": "`wqf build`", "right": "Generates static HTML, CSS, and media assets" }
  ],
  "distractors": [
    "Starts a hosted database server"
  ]
}
```

---

### 4.8 `terminal-output`
A shell command shown in a terminal transcript; the learner picks its output.

- **Fields**:
  - `shell`: `string` (default `"bash"`) — shell label shown with the command.
  - `command`: `string` — the command to display.
  - `options`: `{ id: string; text: string }[]` — Minimum **2** options with unique ids.
  - `correctOptionId`: `string` — Must match one `id` in `options`.
- **Grading**:
  - Exact match: `selectedOptionId === correctOptionId ? points : 0`.

```json
{
  "id": "q8",
  "type": "terminal-output",
  "prompt": "What does this command print?",
  "shell": "bash",
  "command": "echo hello",
  "options": [
    { "id": "a", "text": "`hello`" },
    { "id": "b", "text": "`world`" }
  ],
  "correctOptionId": "a"
}
```

---

### 4.9 `cloze`
Fill-in-the-blank prompt. `prompt` contains `{{blankId}}` markers where inputs are rendered. The prompt is compiled as one Markdown document, so formatting, lists, and tables may contain blanks (`**The {{port}} port**`). Markers inside code spans, code blocks, or math stay literal text; a blank that appears only there fails the build with `E_CLOZE_BLANK_NOT_RENDERED`.

- **Fields**:
  - `blanks`: `{ id: string; acceptedAnswers: string[]; caseSensitive?: boolean; placeholder?: string }[]` (Minimum **1**; ids unique). Every `{{id}}` marker must have a blank and every blank must appear in the prompt at least once.
  - `scoring`: `"exact" | "partial"` (default `"partial"`).
- **Grading**:
  - Each response is trimmed, whitespace-collapsed, and lowercased unless the blank is `caseSensitive`.
  - A blank is correct when its response equals any accepted answer (same normalization).
  - `partial`: `(correct blanks / total blanks) * points`; `exact`: full points only when every blank is correct.

```json
{
  "id": "q9",
  "type": "cloze",
  "prompt": "The default HTTPS port is {{port}}.",
  "points": 1,
  "blanks": [{ "id": "port", "acceptedAnswers": ["443"] }]
}
```

---

## 5. Markdown Quiz Authoring Specification (`.md`)

Markdown quizzes use **YAML frontmatter** + **Level-2 headings (`##`) with attribute blocks** + **CommonMark container directives (`:::name`)**. Using `:::directive` blocks guarantees that bullet lists, numbered lists, code blocks, math, and tables inside a question's `prompt` never collide with answer definitions.

### 5.1 Document Structure
1. **YAML Frontmatter (`--- ... ---`)**: Mirrors top-level `QuizDocument` metadata (`schemaVersion: "1.0"`, `id`, `slug`, `title`, `description`, `lang`, `category`, `difficulty`, `tags`, `filters`, `author`, `estimatedMinutes`, `customCss`, `settings`). `intro` and `questions` come from the document body, not the frontmatter.
2. **Optional Intro**: Any Markdown content between frontmatter and the first `##` question heading becomes `quiz.intro`.
3. **Questions**: Each question starts with a level-2 heading ending with an attribute block:
   ```markdown
   ## Question Title {#q1 type=single-choice points=1}
   ```
   - `#id` sets `question.id` (required).
   - Heading text before `{...}` becomes `question.title` (optional; can be omitted as `## {#q1 type=single-choice}`).
   - Key-value attributes inside `{...}` map to question configuration:
     - `type=...` (required; one of the question types)
     - `points=2` (optional, default `1`)
     - `scoring=partial|exact` (for `multi-select`, `ordering`, `matching`, `cloze`)
     - `grading=self-assessment|keyword` (for `long-answer`)
     - `caseSensitive=true|false`, `trim=true|false`, `normalizeWhitespace=true|false` (for `short-answer`)
     - `minWords=15`, `maxWords=300` (for `long-answer`)
     - `placeholder="e.g. Content-Type"` (for `short-answer` and `long-answer`)
     - `answer=true|false` (for `true-false`; alternative to `:::options`)
     - `command="echo hi"` (required), `shell=zsh` (for `terminal-output`)
     - `pool=security` (question pool membership)
     - `tags=http,basics` (comma-separated)
   - Any other attribute is rejected with `E_UNKNOWN_ATTRIBUTE`.
   - Any Markdown inside the question block outside `:::directive` containers becomes `question.prompt`.
   - Every `:::directive` must be closed with a `:::` line. An unclosed one runs to the end of the file, so a question heading inside it is an error (`E_UNCLOSED_DIRECTIVE`); an unclosed directive at the very end of the file gets a warning (`W_UNCLOSED_DIRECTIVE`).

### 5.2 Directive Containers

| Directive | Used By | Syntax Inside Container |
| --- | --- | --- |
| `:::options` | `single-choice`, `multi-select`, `true-false`, `terminal-output` | GFM task list (exactly one `[x]` for `single-choice`, `true-false`, and `terminal-output`): `- [x] Correct` / `- [ ] Incorrect`. Optional custom option ID prefix `{#optId}` or auto-assigned `opt-1`, `opt-2`, ... For `true-false`, exact 2 items map to `labels` and `correctAnswer`. |
| `:::answers` | `short-answer` | Bullet list of accepted answers (`- Content-Type`). Optional `:::regex` container or `/pattern/` item for `regexPattern`. Flags are not supported (`E_UNSUPPORTED_REGEX_FLAGS`) except `/…/i`, which is redundant with the default case-insensitive matching. Write `\/text/` for a literal answer that starts with `/`. |
| `:::blanks` | `cloze` | Bullet list mapping blank ids to comma-separated accepted answers: `- {#port} 443, https`. An optional trailing group sets per-blank options: `- {#port} 443 (caseSensitive=true placeholder="port number")`. Write `\,` for a comma inside an answer: `- {#n} 1\,000, 1000`. |
| `:::sample-answer` | `long-answer` | Arbitrary rich Markdown for `sampleAnswer`. |
| `:::rubric` | `long-answer` | Bullet list with point weights: `- [2] Criterion description`. |
| `:::keywords` | `long-answer` | Bullet list of keywords with optional settings: `- caching (weight=2)`, `- Cache (weight=2 caseSensitive=true)`, or `- caching`. A trailing group is read as settings only when it contains just `weight`/`caseSensitive`, so `- f(x)` is the term `f(x)`. |
| `:::order` | `ordering` | Ordered list (`1. First`, `2. Second`, ...) written in canonical `correctOrder`. |
| `:::pairs` | `matching` | Bullet list separated by the first `::`: `` - `wqf build` :: Generates static site ``. Write `\::` for a literal `::` on the left side. |
| `:::distractors` | `matching` | Bullet list of non-matching right-side strings. |
| `:::hint` | Any | Arbitrary rich Markdown for `hint`. |
| `:::explanation` | Any | Arbitrary rich Markdown for `explanation`. |

> **True/False Shorthand**: A `true-false` question may either use `:::options` (`- [x] True` / `- [ ] False`, allowing custom labels like `- [x] Yes` / `- [ ] No`) or set `answer=true|false` directly on the heading attribute block (`## {#q3 type=true-false answer=false}`). When using `:::options`, the first item maps to `labels.true`, the second to `labels.false`, and the checked item determines `correctAnswer`.

> **List item ids**: Inside `:::options`, `:::order`, `:::pairs`, `:::rubric`, and `:::blanks`, a list item may start with an optional `{#id}` prefix to control the generated element id (e.g. `- [x] {#opt-a} Answer`, `1. {#step-1} First`, `- {#p1} left :: right`, `- [2] {#r1} Criterion`, `- {#port} 443`). Ids are auto-assigned (`opt-1`, `item-1`, `pair-1`, `r1`, `blank-1`) when omitted. For `cloze`, the id must match a `{{id}}` marker in the prompt and is used in the input's accessible name.

> **Ordering in Markdown**: there is no `correctOrder` syntax; the `:::order` list is written in the correct order. `wqf convert --to md` writes a JSON question's items in its `correctOrder`, so the answer key is preserved.

### 5.3 Complete End-to-End Markdown Example

```markdown
---
schemaVersion: "1.0"
id: web-fundamentals-demo
title: Web Fundamentals & Tooling Quiz
description: Demonstrates all 9 question types and rich content.
category: Web Engineering
difficulty: beginner
tags:
  - http
  - javascript
  - tooling
settings:
  defaultFeedbackMode: immediate
  allowFeedbackModeToggle: true
  passingScore: 70
  layout: paginated
---

Welcome! Read each question carefully. You can switch between **Immediate** and **Deferred** feedback at any time.

## HTTP Created Status {#q1 type=single-choice points=1}

Which HTTP status code indicates a resource was successfully **created**?

:::options
- [ ] `200 OK`
- [x] `201 Created`
- [ ] `202 Accepted`
- [ ] `204 No Content`
- [ ] `301 Moved Permanently`
:::

:::explanation
`201 Created` confirms the request succeeded and created one or more new resources.
:::

## JavaScript Primitives {#q2 type=multi-select points=2 scoring=partial}

Select all **primitive** types in JavaScript:

:::options
- [x] `string`
- [ ] `array`
- [x] `symbol`
- [x] `bigint`
:::

## TypeScript unknown {#q3 type=true-false points=1 answer=false}

In TypeScript, a value of type `unknown` can be assigned directly to `string` without type narrowing.

:::hint
Think about how `unknown` differs from `any`.
:::

## Request Body Media Type {#q4 type=short-answer points=1 caseSensitive=false}

Which HTTP header specifies the media type of the request body?

:::answers
- Content-Type
- content type
:::

## Build-Time Rich Content {#q5 type=long-answer points=4 grading=self-assessment minWords=15}

Explain why compiling Markdown and syntax highlighting at **build time** improves a static quiz site.

:::sample-answer
Build-time compilation avoids shipping heavy Markdown, KaTeX, and Shiki JavaScript bundles to the browser, speeds up initial rendering, and ensures HTML sanitization runs once before deployment.
:::

:::rubric
- [2] Explains reduced client bundle size / zero runtime parser overhead
- [2] Explains faster rendering or build-time HTML sanitization
:::

## Build Pipeline Order {#q6 type=ordering points=3 scoring=partial}

Order the `wqf` pipeline stages from first to last:

:::order
1. Parse `.json` or `.md` source files
2. Validate against the canonical Zod schema
3. Compile rich content and sanitize HTML
4. Emit static HTML and assets to `dist/`
:::

## CLI Commands {#q7 type=matching points=3 scoring=partial}

Match each CLI command to its purpose:

:::pairs
- `wqf validate` :: Checks schema compliance with line/column diagnostics
- `wqf convert` :: Translates between `.md` and `.json`
- `wqf build` :: Emits static HTML, CSS, and media assets
:::

:::distractors
- Starts a hosted SQL database
:::

## Echo Output {#q8 type=terminal-output points=1 command="echo hello"}

What does this command print?

:::options
- [x] `hello`
- [ ] `echo hello`
:::

## HTTPS Port {#q9 type=cloze points=2}

The default HTTPS port is {{port}} and its URL scheme is {{scheme}}.

:::blanks
- {#port} 443
- {#scheme} https
:::
```

---

## 6. Validation Rules & Diagnostic Format

Every validation failure emits a structured diagnostic containing file path, source location (line/column when available), machine code, JSON path, and human-readable fix message:

```text
quizzes/intro.md:42:1  error  [E_TOO_SMALL]  questions[2].options
  "single-choice" requires at least 2 options
```

Key cross-field invariants enforced by Zod `.superRefine()`:
1. Unique `question.id` across the quiz.
2. Unique `option.id` / `item.id` / `pair.id` / `rubric[].id` / `blank.id` within a question.
3. `single-choice`: `correctOptionId` exists in `options`.
4. `multi-select`: `correctOptionIds` is non-empty, unique, and every ID exists in `options`.
5. `short-answer`: at least one of non-empty `acceptedAnswers` or valid `regexPattern`; a `regexPattern` must also pass the backtracking checks in §4.4 (`E_UNSAFE_REGEX`).
6. `long-answer`: when `rubric` is provided, `sum(rubric[].points) === question.points`; when `gradingMode === "keyword"`, `keywords` is non-empty; `maxWords >= minWords`.
7. `ordering`: `items.length >= 2`; if `correctOrder` is given, it must be an exact permutation of `items[].id`.
8. `matching`: `pairs.length >= 2`; `pairs[].right` and `distractors[]` contain no ambiguous duplicate values.
9. `terminal-output`: `options.length >= 2` with unique ids; `correctOptionId` exists in `options`.
10. `cloze`: `blanks` is non-empty with unique ids; every `{{id}}` marker has a blank and every blank appears in the prompt.
11. Pools: `settings.pools[pool]` must not exceed the number of questions tagged with that pool (`E_POOL_TOO_SMALL`), and every key of `settings.pools` must be the `pool` of at least one question (`E_POOL_UNKNOWN`).
