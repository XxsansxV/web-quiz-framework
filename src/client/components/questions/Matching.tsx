import type { JSX } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { shuffleMatchingValues } from "../../../engine";
import type { CompiledMatchingQuestion } from "../../../schema";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useTranslate } from "../../i18n";
import { Icon } from "../Icon";
import { htmlToText, RichContent } from "../RichContent";
import { QuestionFrame } from "./Frame";
import type { QuestionComponentProps } from "./types";
import { useContentLang } from "../../content-lang";

/**
 * Matching: pick a left item, then a right value (two columns on wide
 * screens). At 640px and below each item gets a native `<select>` instead.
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
  const contentLang = useContentLang();
  const matches = answer?.type === "matching" ? answer.matches : {};
  const values = useMemo(
    () => shuffleMatchingValues(question.pairs, question.distractors, `${seed}:${question.id}`),
    [question, seed],
  );
  const [selectedPairId, setSelectedPairId] = useState<string | null>(null);
  const isNarrow = useMediaQuery("(max-width: 640px)");
  const containerRef = useRef<HTMLDivElement>(null);
  /** Focus transfer requested by a keyboard activation, applied after render. */
  const pendingFocus = useRef<{ column: "left" | "right"; index: number } | null>(null);
  const graded = showCorrectAnswer && result !== undefined;
  const editable = disabled !== true;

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
      // A right-side value can only belong to one left item.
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

  const pairStatus = (assigned: string | undefined, right: string): string | undefined => {
    if (!graded) {
      return undefined;
    }
    return assigned === right ? "correct" : "incorrect";
  };

  const correction = (assigned: string | undefined, right: string): JSX.Element | null => {
    if (!graded) {
      return null;
    }
    if (assigned === right) {
      return (
        <span class="wqf-status-label" data-wqf-status="correct">
          <Icon name="check" />
          {t("question.status.correct")}
        </span>
      );
    }
    return (
      <span class="wqf-status-label" data-wqf-status="incorrect">
        <Icon name="close" />
        {t("question.correctMatch", { text: htmlToText(right) })}
      </span>
    );
  };

  if (isNarrow) {
    return (
      <QuestionFrame question={question} disabled={disabled}>
        {editable && (
          <p class="wqf-question__instruction">{t("question.matchingSelectInstruction")}</p>
        )}
        <div class="wqf-matching wqf-matching--select" ref={containerRef}>
          {question.pairs.map((pair, index) => {
            const selectId = `wqf-${question.id}-match-${pair.id}`;
            const assigned = matches[pair.id];
            return (
              <div
                key={pair.id}
                class="wqf-matching__row"
                data-wqf-status={pairStatus(assigned, pair.right)}
              >
                <label class="wqf-matching__row-label" for={selectId}>
                  <span class="wqf-matching__index" aria-hidden="true">
                    {index + 1}
                  </span>
                  <RichContent html={pair.left} class="wqf-matching__label" />
                </label>
                <select
                  id={selectId}
                  class="wqf-select"
                  value={assigned ?? ""}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    if (value === "") {
                      clear(pair.id);
                    } else {
                      assign(pair.id, value);
                    }
                  }}
                >
                  <option value="">{t("question.chooseMatch")}</option>
                  {values.map((value) => (
                    <option key={value} value={value} {...contentLang}>
                      {htmlToText(value)}
                    </option>
                  ))}
                </select>
                {correction(assigned, pair.right)}
              </div>
            );
          })}
        </div>
      </QuestionFrame>
    );
  }

  return (
    <QuestionFrame question={question} disabled={disabled}>
      {editable && <p class="wqf-question__instruction">{t("question.matchingInstruction")}</p>}
      <div class="wqf-matching" ref={containerRef}>
        <div class="wqf-matching__column" role="group" aria-label={t("question.itemsToMatch")}>
          {question.pairs.map((pair, index) => {
            const assigned = matches[pair.id];
            const selected = selectedPairId === pair.id;
            const status = pairStatus(assigned, pair.right);
            return (
              <div
                key={pair.id}
                class={`wqf-matching__pair${selected ? " wqf-matching__pair--selected" : ""}${status === "correct" ? " wqf-matching__pair--correct" : ""}${status === "incorrect" ? " wqf-matching__pair--incorrect" : ""}`}
                data-wqf-status={status}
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
                  <span class="wqf-matching__body">
                    <RichContent html={pair.left} class="wqf-matching__label" />
                    <span
                      class={`wqf-matching__assigned${assigned === undefined ? " wqf-matching__assigned--empty" : ""}`}
                    >
                      <Icon name="arrow-right" />
                      {assigned === undefined ? (
                        t("question.notMatched")
                      ) : (
                        <RichContent html={assigned} class="wqf-inline" />
                      )}
                    </span>
                    {correction(assigned, pair.right)}
                  </span>
                </button>
                {assigned !== undefined && editable && (
                  <button
                    type="button"
                    class="wqf-icon-button wqf-icon-button--quiet wqf-matching__clear"
                    aria-label={t("question.clearMatch", { number: index + 1 })}
                    title={t("question.clearMatch", { number: index + 1 })}
                    onClick={() => {
                      clear(pair.id);
                    }}
                  >
                    <Icon name="close" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div class="wqf-matching__column" role="group" aria-label={t("question.availableMatches")}>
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
                <RichContent html={value} class="wqf-matching__label" />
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
    </QuestionFrame>
  );
}
