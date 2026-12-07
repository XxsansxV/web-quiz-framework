import type { JSX } from "preact";
import { useMemo } from "preact/hooks";
import { shuffleMatchingValues } from "../../../engine";
import type { CompiledMatchingQuestion } from "../../../schema";
import { htmlToText, RichContent } from "../RichContent";
import type { QuestionComponentProps } from "./types";

/** Two-column matching with native `<select>` controls for full keyboard support. */
export function Matching({
  question,
  answer,
  onChange,
  result,
  disabled,
  showCorrectAnswer,
  seed,
}: QuestionComponentProps<CompiledMatchingQuestion>): JSX.Element {
  const matches = answer?.type === "matching" ? answer.matches : {};
  const values = useMemo(
    () => shuffleMatchingValues(question.pairs, question.distractors, `${seed}:${question.id}`),
    [question, seed],
  );

  const setMatch = (pairId: string, value: string): void => {
    const next = { ...matches };
    if (value === "") {
      delete next[pairId];
    } else {
      next[pairId] = value;
    }
    onChange({ type: "matching", matches: next });
  };

  return (
    <fieldset class="wqf-question wqf-question--matching" disabled={disabled}>
      <legend class="wqf-question__prompt">
        <RichContent html={question.prompt} />
      </legend>
      <ol class="wqf-matching">
        {question.pairs.map((pair) => {
          const labelId = `wqf-${question.id}-${pair.id}-label`;
          const selectId = `wqf-${question.id}-${pair.id}-select`;
          const isCorrect =
            showCorrectAnswer && result !== undefined && matches[pair.id] === pair.right;
          const isWrong =
            showCorrectAnswer &&
            result !== undefined &&
            matches[pair.id] !== undefined &&
            matches[pair.id] !== pair.right;
          return (
            <li
              key={pair.id}
              class={`wqf-matching__row${isCorrect ? " wqf-matching__row--correct" : ""}${isWrong ? " wqf-matching__row--incorrect" : ""}`}
            >
              <div id={labelId} class="wqf-matching__left">
                <RichContent html={pair.left} />
              </div>
              <label for={selectId} class="wqf-visually-hidden">
                Match for {htmlToText(pair.left)}
              </label>
              <select
                id={selectId}
                class="wqf-select"
                aria-labelledby={labelId}
                value={matches[pair.id] ?? ""}
                onChange={(event) => {
                  setMatch(pair.id, event.currentTarget.value);
                }}
              >
                <option value="">Select…</option>
                {values.map((value) => (
                  <option key={value} value={value}>
                    {htmlToText(value)}
                  </option>
                ))}
              </select>
            </li>
          );
        })}
      </ol>
    </fieldset>
  );
}
