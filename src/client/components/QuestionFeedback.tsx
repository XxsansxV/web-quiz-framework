import type { JSX } from "preact";
import type { GradeResult, GradeStatus } from "../../engine";
import { formatNumber } from "../format";
import { useTranslate, type MessageKey } from "../i18n";
import { Icon } from "./Icon";
import { RichContent } from "./RichContent";

const STATUS_KEYS: Record<GradeStatus, MessageKey> = {
  correct: "feedback.correct",
  partial: "feedback.partial",
  incorrect: "feedback.incorrect",
  unanswered: "feedback.unanswered",
  "needs-self-review": "feedback.needs-self-review",
};

export interface QuestionFeedbackProps {
  result: GradeResult;
  explanation?: string;
}

/** Live feedback region for a checked question. */
export function QuestionFeedback({ result, explanation }: QuestionFeedbackProps): JSX.Element {
  const t = useTranslate();
  return (
    <div
      class={`wqf-feedback wqf-feedback--${result.status}`}
      data-wqf-status={result.status}
      aria-live="polite"
      tabIndex={-1}
      data-wqf-feedback
    >
      <p class="wqf-feedback__status">
        {result.status === "correct" && <Icon name="check" />}
        {result.status === "incorrect" && <Icon name="close" />}
        <strong>{t(STATUS_KEYS[result.status])}</strong>{" "}
        <span class="wqf-feedback__points">
          {t("feedback.score", {
            points: formatNumber(result.points),
            max: formatNumber(result.maxPoints),
          })}
        </span>
      </p>
      {explanation !== undefined && (
        <RichContent html={explanation} class="wqf-feedback__explanation" />
      )}
    </div>
  );
}
