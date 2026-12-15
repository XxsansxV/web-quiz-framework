import type { JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { countWords, type LongAnswerAnswer } from "../../../engine";
import type { CompiledLongAnswerQuestion } from "../../../schema";
import { formatNumber } from "../../format";
import { useTranslate } from "../../i18n";
import { RichContent } from "../RichContent";
import { QuestionFrame } from "./Frame";
import { KEY_ATTRIBUTE, PRIMARY_KEYS } from "../quiz/keyboard";
import type { QuestionComponentProps } from "./types";
import { useContentLang } from "../../content-lang";

const RATINGS = [
  { value: "met", labelKey: "question.rating.met", hint: "100%" },
  { value: "partially-met", labelKey: "question.rating.partially-met", hint: "50%" },
  { value: "not-met", labelKey: "question.rating.not-met", hint: "0%" },
] as const;

/** Open response with live word count plus rubric or 3-tier self-assessment. */
export function LongAnswer({
  question,
  answer,
  onChange,
  result,
  disabled,
  onCheck,
  reviewMode,
}: QuestionComponentProps<CompiledLongAnswerQuestion>): JSX.Element {
  const t = useTranslate();
  const contentLang = useContentLang();
  const longAnswer = answer?.type === "long-answer" ? answer : undefined;
  const text = longAnswer?.text ?? "";
  const assessment = longAnswer?.selfAssessment;
  const [revealed, setRevealed] = useState(reviewMode === true);
  /** Set when the learner reveals the assessment, to move focus to it. */
  const focusAssessment = useRef(false);
  const assessmentRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (revealed && focusAssessment.current) {
      focusAssessment.current = false;
      // The first criterion or rating, so 1–9 and Space work from there.
      assessmentRef.current
        ?.querySelector<HTMLElement>('input[type="checkbox"], [data-wqf-choice]')
        ?.focus();
    }
  }, [revealed]);
  /** The word-count error only shows once the learner has left the field. */
  const [touched, setTouched] = useState(false);

  const wordCount = countWords(text);
  const belowMin = question.minWords !== undefined && wordCount < question.minWords;
  const aboveMax = question.maxWords !== undefined && wordCount > question.maxWords;
  const boundsValid = !belowMin && !aboveMax;
  const isSelfAssessment = question.gradingMode === "self-assessment";
  // Deferred mode has no per-question check: the sample answer and rubric
  // only appear in the self-review step after submitting.
  const canReveal = reviewMode !== true && onCheck !== undefined && result === undefined;
  const showAssessment =
    isSelfAssessment && (reviewMode === true || result !== undefined || (revealed && canReveal));
  const checkedIds =
    assessment?.kind === "rubric" ? assessment.checkedCriterionIds : ([] as string[]);
  const readOnly = reviewMode === true || disabled === true;

  const update = (patch: Partial<LongAnswerAnswer>): void => {
    onChange({ type: "long-answer", text, ...(longAnswer ?? {}), ...patch });
  };

  const id = `wqf-${question.id}`;
  const textareaId = `${id}-response`;
  const countId = `${id}-count`;
  const revealHelpId = `${id}-reveal-help`;
  const confirmHelpId = `${id}-confirm-help`;
  const checkHelpId = `${id}-check-help`;
  const showBoundsError = !boundsValid && (touched || readOnly);
  const confirmBlocked = assessment === undefined || !boundsValid;

  return (
    <QuestionFrame question={question} disabled={disabled}>
      {readOnly ? (
        <div class="wqf-response">
          <p class="wqf-eyebrow">{t("question.yourResponse")}</p>
          {text.trim() === "" ? (
            <p class="wqf-muted">{t("results.noAnswer")}</p>
          ) : (
            <p class="wqf-response__text">{text}</p>
          )}
        </div>
      ) : (
        <>
          <label for={textareaId} class="wqf-visually-hidden">
            {t("question.yourResponse")}
          </label>
          <textarea
            id={textareaId}
            class="wqf-textarea"
            rows={6}
            {...contentLang}
            value={text}
            placeholder={question.placeholder ?? t("question.writeResponse")}
            aria-describedby={countId}
            aria-invalid={showBoundsError ? "true" : undefined}
            onInput={(event) => {
              update({ text: event.currentTarget.value });
            }}
            onBlur={() => {
              setTouched(true);
            }}
          />
        </>
      )}
      <p
        id={countId}
        class={`wqf-word-count${showBoundsError ? " wqf-word-count--invalid" : ""}`}
        aria-live="polite"
      >
        {t(wordCount === 1 ? "question.wordCount.one" : "question.wordCount.other", {
          count: wordCount,
        })}
        {question.minWords !== undefined && t("question.minWords", { min: question.minWords })}
        {question.maxWords !== undefined && t("question.maxWords", { max: question.maxWords })}
      </p>

      {isSelfAssessment && canReveal && !revealed && (
        <div class="wqf-question__actions">
          <button
            type="button"
            class="wqf-button wqf-button--primary"
            disabled={text.trim() === ""}
            {...{ [KEY_ATTRIBUTE]: "check" }}
            aria-keyshortcuts={PRIMARY_KEYS}
            aria-describedby={text.trim() === "" ? revealHelpId : undefined}
            onClick={() => {
              focusAssessment.current = true;
              setRevealed(true);
            }}
          >
            {t("question.revealSelfAssessment")}
          </button>
          {text.trim() === "" && (
            <p id={revealHelpId} class="wqf-help">
              {t("question.revealHelp")}
            </p>
          )}
        </div>
      )}

      {showAssessment && question.sampleAnswer !== undefined && (
        <section class="wqf-sample-answer" aria-label={t("question.sampleAnswer")}>
          <h3 class="wqf-eyebrow">{t("question.sampleAnswer")}</h3>
          <RichContent html={question.sampleAnswer} />
        </section>
      )}

      <div ref={assessmentRef} class="wqf-assessment">
        {showAssessment && question.rubric !== undefined && (
          <fieldset class="wqf-rubric">
            <legend class="wqf-eyebrow">{t("question.rubric")}</legend>
            {question.rubric.map((criterion) => {
              const inputId = `${id}-rubric-${criterion.id}`;
              return (
                <label key={criterion.id} for={inputId} class="wqf-rubric__item">
                  <input
                    id={inputId}
                    type="checkbox"
                    data-wqf-nav="rubric"
                    checked={checkedIds.includes(criterion.id)}
                    onChange={(event) => {
                      const next = event.currentTarget.checked
                        ? [...checkedIds, criterion.id]
                        : checkedIds.filter((entry) => entry !== criterion.id);
                      update({ selfAssessment: { kind: "rubric", checkedCriterionIds: next } });
                    }}
                  />
                  <RichContent html={criterion.criterion} class="wqf-rubric__criterion" />
                  <span class="wqf-rubric__points">
                    {t("question.rubricPoints", { points: formatNumber(criterion.points) })}
                  </span>
                </label>
              );
            })}
            <button
              type="button"
              class="wqf-button wqf-button--secondary wqf-rubric__none"
              aria-pressed={assessment?.kind === "rubric" && checkedIds.length === 0}
              onClick={() => {
                update({ selfAssessment: { kind: "rubric", checkedCriterionIds: [] } });
              }}
            >
              {t("question.rubricNone")}
            </button>
          </fieldset>
        )}

        {showAssessment && question.rubric === undefined && (
          <div class="wqf-rating" role="group" aria-label={t("question.selfAssessment")}>
            {RATINGS.map((rating) => (
              <button
                key={rating.value}
                type="button"
                class="wqf-button wqf-button--secondary wqf-rating__button"
                data-wqf-choice
                aria-pressed={assessment?.kind === "rating" && assessment.rating === rating.value}
                onClick={() => {
                  update({ selfAssessment: { kind: "rating", rating: rating.value } });
                }}
              >
                {t(rating.labelKey)} <span class="wqf-rating__hint">({rating.hint})</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {!reviewMode && onCheck !== undefined && showAssessment && (
        <div class="wqf-question__actions">
          <button
            type="button"
            class="wqf-button wqf-button--primary"
            disabled={confirmBlocked}
            {...{ [KEY_ATTRIBUTE]: "check" }}
            aria-keyshortcuts={PRIMARY_KEYS}
            aria-describedby={confirmBlocked ? confirmHelpId : undefined}
            onClick={onCheck}
          >
            {t("question.confirmSelfAssessment")}
          </button>
          {confirmBlocked && (
            <p id={confirmHelpId} class="wqf-help">
              {!boundsValid
                ? t("question.wordBoundsHelp")
                : t(
                    question.rubric === undefined
                      ? "question.confirmHelpRating"
                      : "question.confirmHelpRubric",
                  )}
            </p>
          )}
        </div>
      )}

      {!reviewMode && onCheck !== undefined && !isSelfAssessment && (
        <div class="wqf-question__actions">
          <button
            type="button"
            class="wqf-button wqf-button--primary"
            disabled={!boundsValid}
            {...{ [KEY_ATTRIBUTE]: "check" }}
            aria-keyshortcuts={PRIMARY_KEYS}
            aria-describedby={boundsValid ? undefined : checkHelpId}
            onClick={onCheck}
          >
            {t("quiz.check")}
          </button>
          {!boundsValid && (
            <p id={checkHelpId} class="wqf-help">
              {t("question.wordBoundsHelp")}
            </p>
          )}
        </div>
      )}

      {!isSelfAssessment && result !== undefined && question.sampleAnswer !== undefined && (
        <section class="wqf-sample-answer" aria-label={t("question.sampleAnswer")}>
          <h3 class="wqf-eyebrow">{t("question.sampleAnswer")}</h3>
          <RichContent html={question.sampleAnswer} />
        </section>
      )}
    </QuestionFrame>
  );
}
