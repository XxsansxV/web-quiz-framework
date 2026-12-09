import type { JSX } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { shuffleMatchingValues } from "../../../engine";
import type { CompiledMatchingQuestion } from "../../../schema";
import { useTranslate } from "../../i18n";
import { htmlToText, RichContent } from "../RichContent";
import type { QuestionComponentProps } from "./types";

/**
 * Matching: pick a left item, then a right value. Two columns on wide screens;
 * a one-item-at-a-time accordion on narrow screens.
 */
export function Matching({
  question,
  answer,
  onChange,
  result,
  disabled,
  showCorrectAnswer,
  seed,
}: QuestionComponentProps<CompiledMatchingQuestion>): JSX.Element {
  const t = useTranslate();
  const matches = answer?.type === "matching" ? answer.matches : {};
  const values = useMemo(
    () => shuffleMatchingValues(question.pairs, question.distractors, `${seed}:${question.id}`),
    [question, seed],
  );
  const [selectedPairId, setSelectedPairId] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isNarrow, setIsNarrow] = useState(
    () => typeof matchMedia !== "undefined" && matchMedia("(max-width: 640px)").matches,
  );
  const containerRef = useRef<HTMLDivElement>(null);
  /** Focus transfer requested by a keyboard activation, applied after render. */
  const pendingFocus = useRef<{ column: "left" | "right"; index: number } | null>(null);

  useEffect(() => {
    if (typeof matchMedia === "undefined") {
      return;
    }
    const query = matchMedia("(max-width: 640px)");
    const update = (): void => setIsNarrow(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const pending = pendingFocus.current;
    pendingFocus.current = null;
    if (pending === null || containerRef.current === null) {
      return;
    }
    const selector =
      pending.column === "left" ? ".wqf-matching__card--left" : ".wqf-matching__card--right";
    const cards = containerRef.current.querySelectorAll<HTMLButtonElement>(selector);
    cards[pending.index]?.focus();
  });

  const assign = (pairId: string, value: string): Record<string, string> => {
    const next: Record<string, string> = {};
    for (const [key, assigned] of Object.entries(matches)) {
      // A right-side card can only belong to one left item.
      if (key !== pairId && assigned !== value) {
        next[key] = assigned;
      }
    }
    next[pairId] = value;
    onChange({ type: "matching", matches: next });
    return next;
  };

  const clear = (pairId: string): void => {
    const next = { ...matches };
    delete next[pairId];
    onChange({ type: "matching", matches: next });
  };

  const activePair = question.pairs[activeIndex] ?? question.pairs[0];
  const assignAndAdvance = (value: string): void => {
    if (activePair === undefined) {
      return;
    }
    const nextMatches = assign(activePair.id, value);
    const nextIndex = question.pairs.findIndex((pair) => nextMatches[pair.id] === undefined);
    if (nextIndex >= 0) {
      setActiveIndex(nextIndex);
    }
  };

  return (
    <fieldset class="wqf-question wqf-question--matching" disabled={disabled}>
      <legend class="wqf-question__prompt">
        <RichContent html={question.prompt} />
      </legend>
      <p class="wqf-question__instruction">{t("question.matchingInstruction")}</p>

      {isNarrow ? (
        <div class="wqf-matching wqf-matching--accordion" ref={containerRef}>
          {activePair !== undefined && (
            <>
              <p class="wqf-matching__progress">
                {t("question.matchProgress", {
                  current: activeIndex + 1,
                  total: question.pairs.length,
                })}
              </p>
              <div class="wqf-matching__accordion-item">
                <div class="wqf-matching__accordion-prompt">
                  <RichContent html={activePair.left} />
                </div>
                <p class="wqf-matching__accordion-assigned">
                  {matches[activePair.id] === undefined ? (
                    t("question.notMatched")
                  ) : (
                    <RichContent html={matches[activePair.id] ?? ""} />
                  )}
                </p>
                <div
                  class="wqf-matching__column"
                  role="group"
                  aria-label={t("question.availableMatches")}
                >
                  {values.map((value) => (
                    <button
                      key={value}
                      type="button"
                      class={`wqf-matching__card wqf-matching__card--right${matches[activePair.id] === value ? " wqf-matching__card--assigned" : ""}`}
                      aria-pressed={matches[activePair.id] === value}
                      onClick={() => {
                        assignAndAdvance(value);
                      }}
                    >
                      <RichContent html={value} />
                    </button>
                  ))}
                </div>
              </div>
              <div class="wqf-matching__accordion-nav">
                <button
                  type="button"
                  class="wqf-button wqf-button--secondary"
                  disabled={activeIndex === 0}
                  onClick={() => {
                    setActiveIndex(activeIndex - 1);
                  }}
                >
                  {t("question.matchPrevious")}
                </button>
                <button
                  type="button"
                  class="wqf-button wqf-button--secondary"
                  disabled={activeIndex >= question.pairs.length - 1}
                  onClick={() => {
                    setActiveIndex(activeIndex + 1);
                  }}
                >
                  {t("question.matchNext")}
                </button>
              </div>
            </>
          )}
        </div>
      ) : (
        <div class="wqf-matching" ref={containerRef}>
          <div class="wqf-matching__column" role="group" aria-label={t("question.itemsToMatch")}>
            {question.pairs.map((pair, index) => {
              const assigned = matches[pair.id];
              const selected = selectedPairId === pair.id;
              const isCorrect =
                showCorrectAnswer && result !== undefined && assigned === pair.right;
              const isWrong =
                showCorrectAnswer &&
                result !== undefined &&
                assigned !== undefined &&
                assigned !== pair.right;
              return (
                <div
                  key={pair.id}
                  class={`wqf-matching__pair${selected ? " wqf-matching__pair--selected" : ""}${isCorrect ? " wqf-matching__pair--correct" : ""}${isWrong ? " wqf-matching__pair--incorrect" : ""}`}
                >
                  <button
                    type="button"
                    class="wqf-matching__card wqf-matching__card--left"
                    aria-pressed={selected}
                    data-wqf-nav="matching-left"
                    onClick={(event) => {
                      const nextSelected = !selected;
                      setSelectedPairId(nextSelected ? pair.id : null);
                      if (nextSelected && event.detail === 0) {
                        pendingFocus.current = { column: "right", index: 0 };
                      }
                    }}
                  >
                    <span class="wqf-matching__index" aria-hidden="true">
                      {index + 1}
                    </span>
                    <span class="wqf-matching__label">
                      <RichContent html={pair.left} />
                    </span>
                    <span
                      class={`wqf-matching__assigned${assigned === undefined ? " wqf-matching__assigned--empty" : ""}`}
                    >
                      {assigned === undefined ? (
                        t("question.notMatched")
                      ) : (
                        <RichContent html={assigned} />
                      )}
                    </span>
                  </button>
                  {assigned !== undefined && (
                    <button
                      type="button"
                      class="wqf-matching__clear"
                      aria-label={t("question.clearMatch", { number: index + 1 })}
                      onClick={() => {
                        clear(pair.id);
                      }}
                    >
                      ✕
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div
            class="wqf-matching__column"
            role="group"
            aria-label={t("question.availableMatches")}
          >
            {values.map((value) => {
              const assignedTo = Object.entries(matches).find(
                ([, matched]) => matched === value,
              )?.[0];
              const assignedIndex = question.pairs.findIndex((pair) => pair.id === assignedTo);
              return (
                <button
                  key={value}
                  type="button"
                  class={`wqf-matching__card wqf-matching__card--right${assignedTo === undefined ? "" : " wqf-matching__card--assigned"}`}
                  data-wqf-nav="matching-right"
                  aria-label={
                    assignedIndex >= 0
                      ? t("question.matchAssigned", {
                          number: assignedIndex + 1,
                          text: htmlToText(value),
                        })
                      : htmlToText(value)
                  }
                  onClick={(event) => {
                    if (selectedPairId === null) {
                      if (assignedTo !== undefined) {
                        setSelectedPairId(assignedTo);
                      }
                      return;
                    }
                    const nextMatches = assign(selectedPairId, value);
                    const assignedPairId = selectedPairId;
                    setSelectedPairId(null);
                    if (event.detail === 0) {
                      const nextIndex = question.pairs.findIndex(
                        (pair) => nextMatches[pair.id] === undefined,
                      );
                      pendingFocus.current = {
                        column: "left",
                        index:
                          nextIndex >= 0
                            ? nextIndex
                            : question.pairs.findIndex((pair) => pair.id === assignedPairId),
                      };
                    }
                  }}
                >
                  <RichContent html={value} />
                  {assignedIndex >= 0 && (
                    <span class="wqf-matching__index" aria-hidden="true">
                      {assignedIndex + 1}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </fieldset>
  );
}
