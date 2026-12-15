import type { JSX } from "preact";
import { useState } from "preact/hooks";
import type { Answer, GradeResult } from "../../../engine";
import type { CompiledQuestion } from "../../../schema";
import { formatNumber } from "../../format";
import { useTranslate } from "../../i18n";
import { Icon } from "../Icon";
import { RichContent } from "../RichContent";
import { AnswerSummary, CorrectAnswerSummary } from "./AnswerSummary";
import { GRADE_STATUS_KEYS } from "./status";
import { useContentLang } from "../../content-lang";

export interface ReviewListProps {
  results: GradeResult[];
  questionsById: Map<string, CompiledQuestion>;
  answers: Record<string, Answer>;
  showCorrectAnswer: boolean;
}

/**
 * One collapsible card per question (open unless correct): prompt, the
 * learner's answer, the answer key when it was missed, and the explanation.
 */
export function ReviewList({
  results,
  questionsById,
  answers,
  showCorrectAnswer,
}: ReviewListProps): JSX.Element {
  const t = useTranslate();
  const contentLang = useContentLang();
  const [onlyMissed, setOnlyMissed] = useState(false);
  return (
    <section class="wqf-results__review" aria-labelledby="wqf-review-title">
      <div class="wqf-results__review-header">
        <h2 id="wqf-review-title">{t("results.review")}</h2>
        <button
          type="button"
          class="wqf-button wqf-button--secondary wqf-button--small"
          aria-pressed={onlyMissed}
          onClick={() => setOnlyMissed(!onlyMissed)}
        >
          {t("results.reviewMissed")}
        </button>
      </div>
      {results.map((result, index) => {
        const question = questionsById.get(result.questionId);
        if (question === undefined || (onlyMissed && result.status === "correct")) {
          return null;
        }
        return (
          <details
            key={question.id}
            class="wqf-card wqf-review-card"
            data-wqf-status={result.status}
            open={result.status !== "correct"}
          >
            <summary class="wqf-review-card__header">
              <Icon name="chevron-down" />
              <span class="wqf-review-card__title">
                {t("quiz.question", { number: index + 1 })}
                {question.title !== undefined && (
                  <>
                    {": "}
                    <span {...contentLang}>{question.title}</span>
                  </>
                )}
              </span>
              <span class={`wqf-badge wqf-badge--${result.status}`}>
                {t(GRADE_STATUS_KEYS[result.status])}
              </span>
              <span class="wqf-review-card__points">
                {t("feedback.score", {
                  points: formatNumber(result.points),
                  max: formatNumber(result.maxPoints),
                })}
              </span>
            </summary>
            <div class="wqf-review-card__body">
              {question.type === "cloze" ? null : <RichContent html={question.prompt} />}
              <section class="wqf-review-card__section" aria-label={t("results.yourAnswer")}>
                <h3 class="wqf-eyebrow">{t("results.yourAnswer")}</h3>
                <AnswerSummary question={question} answer={answers[question.id]} />
              </section>
              {showCorrectAnswer && result.status !== "correct" && (
                <section class="wqf-review-card__section" aria-label={t("results.correctAnswer")}>
                  <h3 class="wqf-eyebrow">{t("results.correctAnswer")}</h3>
                  <CorrectAnswerSummary question={question} />
                </section>
              )}
              {question.explanation !== undefined && (
                <section class="wqf-review-card__section" aria-label={t("results.explanation")}>
                  <h3 class="wqf-eyebrow">{t("results.explanation")}</h3>
                  <RichContent html={question.explanation} class="wqf-review-card__explanation" />
                </section>
              )}
            </div>
          </details>
        );
      })}
    </section>
  );
}
