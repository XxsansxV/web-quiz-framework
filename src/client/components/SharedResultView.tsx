import type { JSX } from "preact";
import type { CompiledQuiz } from "../../schema";
import { contentLangAttributes } from "../content-lang";
import { formatDateTime, formatNumber } from "../format";
import { useTranslate } from "../i18n";
import type { SharedResult } from "../share";
import { Icon } from "./Icon";
import { GRADE_STATUS_KEYS } from "./results/status";

export interface SharedResultViewProps {
  quiz: CompiledQuiz;
  result: SharedResult;
}

/** Read-only view of a result decoded from a share URL. */
export function SharedResultView({ quiz, result }: SharedResultViewProps): JSX.Element {
  const t = useTranslate();
  const questionsById = new Map(quiz.questions.map((question) => [question.id, question]));
  const contentLang = contentLangAttributes(quiz.lang);

  return (
    <div class="wqf-root wqf-root--quiz">
      <header class="wqf-topbar">
        <a
          class="wqf-icon-button wqf-icon-button--text wqf-icon-button--exit"
          href="../../index.html"
          aria-label={t("common.exitQuiz")}
          title={t("common.exitQuiz")}
        >
          <Icon name="close" />
          <span class="wqf-icon-button__label">{t("common.exit")}</span>
        </a>
        <p class="wqf-topbar__title" {...contentLang}>
          {quiz.title}
        </p>
      </header>
      <main id="wqf-main" class="wqf-results">
        <section class="wqf-card wqf-results__summary" aria-labelledby="wqf-shared-title">
          <h1 id="wqf-shared-title" class="wqf-results__title">
            {t("shared.title")}
          </h1>
          <p class="wqf-results__score">
            {formatNumber(result.score)} / {formatNumber(result.maxScore)}{" "}
            <span>({formatNumber(result.percentage)}%)</span>
          </p>
          <p class={`wqf-badge ${result.passed ? "wqf-badge--passed" : "wqf-badge--failed"}`}>
            {result.passed ? t("results.passed") : t("results.notPassed")}
          </p>
          {result.completedAt !== undefined && (
            <p class="wqf-muted">{formatDateTime(result.completedAt)}</p>
          )}
          {result.integrity !== undefined && (
            <p class="wqf-muted">
              {t("integrity.shared", {
                leaves: result.integrity.leaves,
                copies: result.integrity.copies,
              })}
            </p>
          )}
          <p class="wqf-results__note">{t("shared.note")}</p>
          <div class="wqf-results__actions">
            <a class="wqf-button wqf-button--primary" href="index.html">
              {t("shared.takeQuiz")}
            </a>
          </div>
        </section>

        <section class="wqf-card wqf-shared-review" aria-labelledby="wqf-shared-review-title">
          <h2 id="wqf-shared-review-title">{t("results.review")}</h2>
          <table class="wqf-shared-table">
            <tbody>
              {result.results.map((entry, index) => {
                const question = questionsById.get(entry.id);
                return (
                  <tr key={entry.id}>
                    <th scope="row">
                      {t("quiz.question", { number: index + 1 })}
                      {question?.title === undefined ? (
                        ""
                      ) : (
                        <>
                          {": "}
                          <span {...contentLang}>{question.title}</span>
                        </>
                      )}
                    </th>
                    <td>
                      <span class={`wqf-badge wqf-badge--${entry.status}`}>
                        {t(GRADE_STATUS_KEYS[entry.status])}
                      </span>
                    </td>
                    <td class="wqf-shared-table__points">
                      {t("feedback.score", {
                        points: formatNumber(entry.points),
                        max: formatNumber(entry.max),
                      })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </main>
    </div>
  );
}
