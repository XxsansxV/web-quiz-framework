import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { countWords, type LongAnswerAnswer } from "../../../engine";
import type { CompiledLongAnswerQuestion } from "../../../schema";
import { RichContent } from "../RichContent";
import type { QuestionComponentProps } from "./types";

const RATINGS = [
  { value: "met", label: "Met expectations", hint: "100%" },
  { value: "partially-met", label: "Partially met", hint: "50%" },
  { value: "not-met", label: "Not met", hint: "0%" },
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
  const longAnswer = answer?.type === "long-answer" ? answer : undefined;
  const text = longAnswer?.text ?? "";
  const assessment = longAnswer?.selfAssessment;
  const [revealed, setRevealed] = useState(reviewMode === true);

  const wordCount = countWords(text);
  const belowMin = question.minWords !== undefined && wordCount < question.minWords;
  const aboveMax = question.maxWords !== undefined && wordCount > question.maxWords;
  const boundsValid = !belowMin && !aboveMax;
  const isSelfAssessment = question.gradingMode === "self-assessment";
  const checkedIds =
    assessment?.kind === "rubric" ? assessment.checkedCriterionIds : ([] as string[]);

  const update = (patch: Partial<LongAnswerAnswer>): void => {
    onChange({ type: "long-answer", text, ...(longAnswer ?? {}), ...patch });
  };

  const textareaId = `wqf-${question.id}-response`;

  return (
    <fieldset class="wqf-question wqf-question--long-answer" disabled={disabled}>
      <legend class="wqf-question__prompt">
        <RichContent html={question.prompt} />
      </legend>
      <label for={textareaId} class="wqf-visually-hidden">
        Your response
      </label>
      <textarea
        id={textareaId}
        class="wqf-textarea"
        rows={5}
        value={text}
        readOnly={reviewMode}
        placeholder={question.placeholder ?? "Write your response"}
        onInput={(event) => {
          update({ text: event.currentTarget.value });
        }}
      />
      <p
        class={`wqf-word-count${boundsValid ? "" : " wqf-word-count--invalid"}`}
        aria-live="polite"
      >
        {wordCount} word{wordCount === 1 ? "" : "s"}
        {question.minWords !== undefined && ` (min ${question.minWords})`}
        {question.maxWords !== undefined && ` (max ${question.maxWords})`}
      </p>

      {isSelfAssessment && !revealed && (
        <button
          type="button"
          class="wqf-button wqf-button--secondary"
          disabled={text.trim() === ""}
          onClick={() => {
            setRevealed(true);
          }}
        >
          Reveal sample answer &amp; rubric
        </button>
      )}

      {isSelfAssessment && revealed && question.sampleAnswer !== undefined && (
        <section class="wqf-sample-answer" aria-label="Sample answer">
          <h4 class="wqf-sample-answer__title">Sample answer</h4>
          <RichContent html={question.sampleAnswer} />
        </section>
      )}

      {isSelfAssessment && revealed && question.rubric !== undefined && (
        <fieldset class="wqf-rubric">
          <legend>Self-assessment rubric</legend>
          {question.rubric.map((criterion) => {
            const inputId = `wqf-${question.id}-rubric-${criterion.id}`;
            return (
              <label key={criterion.id} for={inputId} class="wqf-rubric__item">
                <input
                  id={inputId}
                  type="checkbox"
                  checked={checkedIds.includes(criterion.id)}
                  onChange={(event) => {
                    const next = event.currentTarget.checked
                      ? [...checkedIds, criterion.id]
                      : checkedIds.filter((id) => id !== criterion.id);
                    update({ selfAssessment: { kind: "rubric", checkedCriterionIds: next } });
                  }}
                />
                <span class="wqf-rubric__criterion">
                  <RichContent html={criterion.criterion} />
                  <span class="wqf-rubric__points">+{criterion.points} pts</span>
                </span>
              </label>
            );
          })}
        </fieldset>
      )}

      {isSelfAssessment && revealed && question.rubric === undefined && (
        <div class="wqf-rating" role="group" aria-label="Self-assessment">
          {RATINGS.map((rating) => (
            <button
              key={rating.value}
              type="button"
              class="wqf-button wqf-button--secondary wqf-rating__button"
              aria-pressed={assessment?.kind === "rating" && assessment.rating === rating.value}
              onClick={() => {
                update({ selfAssessment: { kind: "rating", rating: rating.value } });
              }}
            >
              {rating.label} <span class="wqf-rating__hint">({rating.hint})</span>
            </button>
          ))}
        </div>
      )}

      {!reviewMode && onCheck !== undefined && isSelfAssessment && revealed && (
        <button
          type="button"
          class="wqf-button"
          disabled={assessment === undefined || !boundsValid}
          onClick={onCheck}
        >
          Confirm self-assessment
        </button>
      )}

      {!reviewMode && onCheck !== undefined && !isSelfAssessment && (
        <button type="button" class="wqf-button" disabled={!boundsValid} onClick={onCheck}>
          Check answer
        </button>
      )}

      {!isSelfAssessment && result !== undefined && question.sampleAnswer !== undefined && (
        <section class="wqf-sample-answer" aria-label="Sample answer">
          <h4 class="wqf-sample-answer__title">Sample answer</h4>
          <RichContent html={question.sampleAnswer} />
        </section>
      )}
    </fieldset>
  );
}
