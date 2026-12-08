import type { JSX } from "preact";
import type { CompiledQuiz } from "../../schema";
import { useTranslate } from "../i18n";
import type { SharedResult } from "../share";
import { GRADE_STATUS_KEYS } from "./ResultsView";

export interface SharedResultViewProps {
  quiz: CompiledQuiz;
  result: SharedResult;
}

/** Read-only view of a result decoded from a share URL. */
export function SharedResultView({ quiz, result }: SharedResultViewProps): JSX.Element {
  const t = useTranslate();
  const questionsById = new Map(quiz.questions.map((question) => [question.id, question]));

  return (
    <div class="wqf-root wqf-root--quiz">
      <header class="wqf-topbar">
        <a
          class="wqf-icon-button wqf-icon-button--text wqf-icon-button--exit"
          href="../../index.html"
          aria-label={t("common.exitQuiz")}
          title={t("common.exitQuiz")}
        >
          <span aria-hidden="true">✕</span>
          <span class="wqf-icon-button__label">{t("common.exit")}</span>
        </a>
        <h1 class="wqf-topbar__title">{quiz.title}</h1>
      </header>
      <main class="wqf-results">
        <section class="wqf-results__summary" aria-labelledby="wqf-shared-title">
          <h2 id="wqf-shared-title" class="wqf-results__title">
            {t("shared.title")}
          </h2>
          <p class="wqf-results__score">
            {result.score} / {result.maxScore} <span>({result.percentage}%)</span>
          </p>
          <p class={`wqf-badge ${result.passed ? "wqf-badge--passed" : "wqf-badge--failed"}`}>
            {result.passed ? t("results.passed") : t("results.notPassed")}
          </p>
          {result.completedAt !== undefined && (
            <p class="wqf-muted">{new Date(result.completedAt).toLocaleString()}</p>
          )}
          <p class="wqf-muted">{t("shared.note")}</p>
          <div class="wqf-results__actions">
            <a class="wqf-button wqf-button--primary" href="index.html">
              {t("shared.takeQuiz")}
            </a>
          </div>
        </section>

        <section class="wqf-results__review" aria-labelledby="wqf-shared-review-title">
          <h2 id="wqf-shared-review-title">{t("results.review")}</h2>
          {result.results.map((entry, index) => {
            const question = questionsById.get(entry.id);
            return (
              <article key={entry.id} class="wqf-review-card">
                <header class="wqf-review-card__header">
                  <h3>
                    {t("quiz.question", { number: index + 1 })}
                    {question?.title === undefined ? "" : `: ${question.title}`}
                  </h3>
                  <span class={`wqf-badge wqf-badge--${entry.status}`}>
                    {t(GRADE_STATUS_KEYS[entry.status])}
                  </span>
                  <span class="wqf-review-card__points">
                    {t("feedback.score", { points: entry.points, max: entry.max })}
                  </span>
                </header>
              </article>
            );
          })}
        </section>
      </main>
    </div>
  );
}
