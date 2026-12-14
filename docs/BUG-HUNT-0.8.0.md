# Bug Hunt Report — web-quiz-framework 0.8.0

**Version tested:** 0.8.0 (`bc84428` “Release 0.8.0”, npm `web-quiz-framework@0.8.0`)
**Date:** 2026-12-14 · **Environment:** Linux, Node v26.14.0, npm 12.2.3
**Method:** black-box probing with the published 0.8.0 CLI on scratch sites, plus a
real sample site exercising fonts/media/covers (`quiz-080/`), browser verification
(Chrome AX tree, keyboard-driven playthroughs), engine-level fuzzing via `tsx`,
and source review of the involved modules. Baseline gates on the repo at this
commit: `typecheck` ✅, `lint` ✅, 401/401 unit tests ✅, `npm run test:package` ✅.

## Summary

| # | Severity | Bug | Component |
| --- | --- | --- | --- |
| 1 | Medium | Per-quiz `customCss` symlink escapes the quizzes root and is published verbatim | `src/generator/discover.ts` |
| 2 | Medium | KaTeX math is excluded from accessible names — math-only option differences are indistinguishable by control | `src/content/compiler.ts`, `src/content/sanitize.ts` |
| 3 | Medium | Unclosed Markdown directive mid-file silently drops all following questions | `src/parsers/markdown.ts` |
| 4 | Low | `wqf validate` passes sites that `wqf build` rejects (external resources, path containment, missing media) | `src/cli` validate path |
| 5 | Low | `gradeQuestion` throws on malformed same-type text answers instead of returning `unanswered` | `src/engine/grading/` |
| 6 | Low | `isInsideDirectory` rejects legitimate `..`-prefixed filenames inside the root | `src/content/assets.ts` |
| 7 | Low | `<picture>`/`srcset` is silently stripped — responsive images degrade with no diagnostic | `src/content/sanitize.ts`, `src/content/assets.ts` |
| 8 | Low | Some parser diagnostics have no file:line:column location | `src/parsers/markdown.ts` |
| 9 | Low | `themeSeed` is silently ignored when the theme is not `default` | `src/generator/templates.ts` |

---

## 1. [Medium] Per-quiz `customCss` symlink escapes the quizzes root

**Expected:** per-quiz `customCss` must resolve inside the quizzes directory
(docs and error `E_QUIZ_CUSTOM_CSS_OUTSIDE_ROOT` say so), mirroring media files.

**Observed:** the check in `readQuizCustomCss` (`src/generator/discover.ts:150`)
is lexical only (`resolve` + `isInsideDirectory`). A symlink inside `quizzes/`
pointing outside is followed and its contents are emitted into
`dist/assets/wqf-quiz-custom-*.css`. Media handling in
`src/content/assets.ts:169` does the extra `realpathSync` containment check —
CSS does not.

**Reproduction:**

```bash
mkdir -p quizzes/styles
echo ':root { --wqf-accent: #ff00ff; }' > /tmp/evil.css
ln -s /tmp/evil.css quizzes/styles/linked.css
# quiz frontmatter: customCss: ./styles/linked.css
wqf build   # exit 0; dist/assets/wqf-quiz-custom-*.css contains #ff00ff
```

**Suggested fix:** after the lexical check (and existence check), verify
`isInsideDirectory(realpathSync(quizzesDir), realpathSync(quizCssPath))`,
reusing the pattern from `assets.ts`. Add a symlink-escape regression test
next to the existing `E_QUIZ_CUSTOM_CSS_OUTSIDE_ROOT` tests.

*Note:* site-level `customCss`/`favicon`/`logo`/font files have no containment
by design (site-owner config) — this bug is specifically about the per-quiz
field, whose documented boundary is the quizzes directory. Quiz files are more
likely than the site config to come from less-trusted contributors.

## 2. [Medium] KaTeX math excluded from accessible names

**Expected:** answer options that differ only in math (e.g. “About $20$ m”,
“About $200$ m”, “About $1{,}000$ m”) have distinct accessible names
(WCAG 4.1.2 Name, Role, Value).

**Observed:** in Chrome’s accessibility tree every radio’s name collapses to
“About m”. The numbers *do* exist as browse-mode text nodes (from the MathML),
so content browsing works, but name-from-content for the radio label excludes
the MathML subtree — a screen-reader user listing form controls hears three
identical options. The compiled HTML is otherwise correct: KaTeX’s visual
layer carries `aria-hidden="true"` and the `<math>` element (with
`<annotation encoding="application/x-tex">`) is exposed.

**Reproduction:** any single-choice question whose options differ only inside
`$…$`; serve the built site, open the question, inspect the AX tree
(radio names), or navigate controls with a screen reader in forms mode.

**Suggested fix (one of):**

- Post-process KaTeX output in the compiler to put a plain-text `aria-label`
  on `<math>` (derived from the MathML text content or the TeX annotation) —
  requires allowing `aria-label` on `math` in `src/content/sanitize.ts:118`;
- or emit visually-hidden text with the math’s text content next to `<math>`;
- plus a regression test asserting distinct accessible names for math options
  (the Playwright a11y spec is the natural home).

**Author-side workaround until fixed:** write essential numbers/labels as
plain text, reserving `$…$` for display formulas with a prose explanation.

## 3. [Medium] Unclosed directive silently drops following questions

**Expected:** an unclosed `:::options` (or any container directive) is a
diagnosable authoring error.

**Observed:** `wqf validate` exits 0 and `wqf convert` happily drops every
question after the unclosed directive — no diagnostic at all. The container
swallows the following headings (remark-directive extends unclosed containers
to end-of-document), so the parser sees one question and stops.

**Reproduction:**

```markdown
## Q1 {#q1 type=single-choice}

Prompt one.

:::options
- [x] A
- [ ] B

## Q2 {#q2 type=single-choice}

Prompt two.
…
```

`wqf validate` → “1 quiz file(s) valid”; convert → only `q1` in the output.

(Unclosed-at-EOF happens to parse correctly today, but is equally silent.)

**Suggested fix:** during MD parsing, diagnose headings nested inside a
container directive’s children (`E_UNCLOSED_DIRECTIVE` or similar) — headings
inside directives are never valid in this format — and/or check whether a
container’s end position reaches EOF in a multi-question section. Add a
round-trip test with an unclosed directive followed by another question.

## 4. [Low] `validate` passes sites that `build` rejects

**Observed:** `wqf validate` is schema/parser-level only. All of these pass
validation (exit 0) and fail the build (exit 1):

- remote media / remote cover / remote font stylesheet without an
  `externalResources` allowance — `E_EXTERNAL_RESOURCE` (build only);
- per-quiz `customCss` pointing outside the quizzes dir —
  `E_QUIZ_CUSTOM_CSS_OUTSIDE_ROOT` (build only);
- missing or outside-root media files (build only).

Reproduced multiple times this session, e.g. validate → “1 quiz file(s) valid”
while build reports the errors above.

**Suggested fix:** run the generator’s preflight checks (external-resource
policy with default deny, per-quiz CSS containment/existence, media
existence/containment) as part of `validate`, or document prominently that
“valid” does not mean “buildable” and which checks are deferred.

## 5. [Low] `gradeQuestion` throws on malformed same-type text answers

**Expected:** per its doc comment, `gradeQuestion` treats “mismatched or
missing answers as unanswered” (`src/engine/grading/index.ts:51`). It checks
only `answer.type === question.type`, then the grader assumes the payload
shape.

**Observed:** same-type but malformed payloads throw `TypeError`:

| Call | Result |
| --- | --- |
| `gradeShortAnswer(q, {type:"short-answer", text:42})` | throws `raw.trim is not a function` |
| `gradeLongAnswer(q, {type:"long-answer", text:42})` | throws `text.trim is not a function` |
| `gradeCloze(q, {type:"cloze", responses:{b1:42}})` | throws `value.trim is not a function` |

Other graders (single/multi-select, ordering, matching, true-false) degrade
gracefully — the inconsistency is in the three text-based graders.

**Reachability:** the stock client is protected — session restore filters
with `isAnswer` (`src/engine/session.ts:463`), and the validators in
`src/engine/grading/answers.ts` check exactly these shapes. The throw is
reachable through the public engine API (`web-quiz-framework/engine`),
custom `QuizGrader`s, and any embedder grading unvalidated answers — the
exact use case the validators’ comment describes (“saved progress, and in v2
a grading request”).

**Suggested fix:** in `gradeQuestion`, return the unanswered result when
`!isAnswer(answer) || answer.type !== question.type`; or make the three
graders defensive like the others. Add malformed-payload cases to the
grading tests.

## 6. [Low] `isInsideDirectory` rejects `..`-prefixed filenames

`src/content/assets.ts:98-101` uses `rel.startsWith("..")`, so a legitimate
file directly inside the root named `..hidden.jpg`
(`quizzes/..hidden.jpg`, referenced as `./..hidden.jpg`) is rejected with
`E_MEDIA_OUTSIDE_ROOT`. Same helper guards per-quiz CSS and the `outDir`
safety check. Fix: `rel === ".." || rel.startsWith("../")` (plus the Windows
separator variant), with a unit test beside the existing containment tests.

## 7. [Low] `<picture>`/`srcset` silently stripped

The sanitizer allows the `<picture>` tag but `srcset` is allowed on neither
`img` (default schema) nor `source` (overridden allowlist in
`sanitize.ts:131`). Authored responsive images therefore lose their
candidates at build time with no diagnostic; the fallback `src` still works,
so the page looks fine while the responsive intent silently vanishes.
Verified: `<img src="./media/x.jpg" srcset="https://evil.example/a.jpg 1x">`
builds cleanly and the output contains no `srcset` and no remote URL
(secure, but silent).

**Suggested fix (either):** process `srcset` in `rehypeMediaAssets`
(localize each candidate; external-check remotes), or drop `<picture>` from
the allowlist / emit a warning diagnostic when `srcset` is stripped.

## 8. [Low] Parser diagnostics without locations

Schema errors carry `file:line:col` plus the schema path (e.g.
`diag.md:7:1 error [E_INVALID_UNION] questions[0].type`), but parser-level
errors such as `E_UNKNOWN_QUESTION_TYPE` and `E_UNEXPECTED_DIRECTIVE` are
printed with no location at all, even though the heading node’s position is
known. This cuts against the documented diagnostic format (file, line,
column, schema path) in `AGENTS.md`. Fix: thread node positions through the
parser diagnostics in `src/parsers/markdown.ts`.

## 9. [Low] `themeSeed` silently ignored for non-`default` themes

`themeSeed` is applied only when the effective theme is `default`
(`src/generator/templates.ts:278,327`), per the changelog. Setting
`themeSeed` together with `theme: "vibrant"|"classic"|"minimal"` (site or
per-quiz) builds successfully with no warning and no effect — verified: no
seed tokens in any emitted CSS, no diagnostic. Fix: emit a warning when a
seed is configured but the theme won’t consume it.

---

## Checked and clean (no bug found)

- **Baseline gates:** typecheck, lint, 401 unit tests, package smoke test all pass at `bc84428`.
- **Script/HTML injection:** quiz titles/authors containing `</script>`,
  `<svg onload=…>`, quotes, etc. are safely escaped everywhere — `<title>`
  and OG meta are entity-escaped; embedded JSON payloads use `\u003c`, so the
  script blocks cannot be broken out of.
- **Media containment (lexical + symlinks):** `../` traversal, absolute
  paths, and symlink escapes for *media* (incl. covers, posters, caption
  tracks) are all correctly rejected; extension allowlists are enforced
  per element (poster images and `.vtt` tracks included).
- **External-resource gate:** allowlist entries are schema-validated as
  canonical origins (explicit `:443` and uppercase entries are
  `E_INVALID_SCHEMA`, fail-closed); `URL().origin` normalization defeats
  userinfo/suffix tricks; the CSS URL scanner correctly handles comments,
  strings, `@import`, `url()`, and `image-set()` (also unit-tested).
  Remote *covers* are gated too.
- **Schema cross-validation:** 21 of 22 nonsense variants correctly rejected
  with precise codes — non-positive/fractional-edge points, out-of-range
  `passingScore`, duplicate option/question ids, unknown
  `correctOptionId`, invalid `regexPattern` (`E_INVALID_REGEX`), unused or
  undefined cloze blanks, `minWords > maxWords`, keyword/rubric shapes,
  ordering permutation checks, duplicate matching right-values,
  multi-select with no correct option, bad `themeSeed`, pool-too-small.
  (The one accepted case — keyword weights not summing to `points` — is by
  design: grading scales `matched/total × points`.)
- **Convert/import/export:** md→json→md→json round-trip is lossless
  (modulo default-filling) including `cover`, `customCss`, `themeSeed`,
  `pools`, `integrity`, `regexPattern`, keyword weights, custom true/false
  labels, cloze placeholders, terminal shell. CSV import handles quoting,
  escaped quotes, BOM, CRLF, and blank lines; Anki text import handles tabs
  and strips HTML. QTI 2.1 and SCORM 1.2 exports succeed on a media-heavy quiz.
- **Dev server:** encoded traversal probes (`%2e%2e%2f…`) return the SPA
  fallback page, never file contents.
- **Runtime flows verified in-browser:** fonts (`fonts` config: Fraunces +
  IBM Plex Mono self-hosted, Inter via allowlisted stylesheet — all loaded,
  heading font preloaded), catalog covers, image/video/audio with poster
  and caption tracks, answer→check→finish flow, results screen, catalog
  progress (“1 of 2 quizzes completed”), progress persistence across reload
  (`wqf:progress:v1:<slug>`).
- **Engine grading semantics:** select-all spam and wrong-only selections
  score 0 under partial credit; ordering/matching/cloze partial credit
  behaves sensibly for well-formed answers; malformed same-type payloads in
  the non-text graders return `unanswered`/`incorrect` rather than throwing
  (see bug 5 for the exceptions).

## Not tested / limits of this hunt

- Playwright e2e + visual suites not run (browsers not installed in this
  environment); axe scans therefore not re-run.
- KaTeX finding (bug 2) is based on Chrome’s AX tree; browse-mode reading
  with real screen readers (NVDA/JAWS/VoiceOver + MathML support) may differ
  — the accessible-*name* problem is browser-independent accname behaviour
  as far as we can tell, but a real SR pass would confirm user impact.
- Windows path separators reviewed by reading only; all probes ran on Linux.
- Offline service-worker output inspected at build level only (no offline
  browser test run); embed API exercised via the repo’s own package fixture,
  not a fresh host app this round.
- Performance/load behaviour and the experimental `QuizGrader` server seam
  (v2) were out of scope.
