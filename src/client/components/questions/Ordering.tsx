import type { JSX } from "preact";
import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { resolveCorrectOrder, shuffleOrderingItems } from "../../../engine";
import type { CompiledOrderingQuestion } from "../../../schema";
import { htmlToText, RichContent } from "../RichContent";
import type { QuestionComponentProps } from "./types";

/** Keyboard-operable ordering list with explicit move up/down controls. */
export function Ordering({
  question,
  answer,
  onChange,
  result,
  disabled,
  showCorrectAnswer,
  seed,
}: QuestionComponentProps<CompiledOrderingQuestion>): JSX.Element {
  const [announcement, setAnnouncement] = useState("");
  const listRef = useRef<HTMLOListElement>(null);
  const previousRects = useRef<Map<string, DOMRect> | null>(null);
  const order = answer?.type === "ordering" ? answer.order : [];

  const presented = useMemo(() => {
    const byId = new Map(question.items.map((item) => [item.id, item]));
    if (order.length > 0) {
      const ordered = order
        .map((id) => byId.get(id))
        .filter((item): item is NonNullable<typeof item> => item !== undefined);
      const remaining = question.items.filter((item) => !order.includes(item.id));
      return [...ordered, ...remaining];
    }
    return shuffleOrderingItems(
      question.items,
      resolveCorrectOrder(question),
      `${seed}:${question.id}`,
    );
  }, [question, order, seed]);

  const move = (index: number, direction: -1 | 1): void => {
    const target = index + direction;
    const current = presented[index];
    const other = presented[target];
    if (current === undefined || other === undefined) {
      return;
    }
    const list = listRef.current;
    if (list !== null) {
      previousRects.current = new Map(
        [...list.children].map((child) => [
          (child as HTMLElement).dataset["id"] ?? "",
          child.getBoundingClientRect(),
        ]),
      );
    }
    const next = [...presented];
    next[index] = other;
    next[target] = current;
    onChange({ type: "ordering", order: next.map((item) => item.id) });
    setAnnouncement(
      `Moved "${htmlToText(current.text)}" to position ${target + 1} of ${next.length}`,
    );
  };

  // FLIP animation: items slide from their old position to the new one.
  useLayoutEffect(() => {
    const previous = previousRects.current;
    previousRects.current = null;
    const list = listRef.current;
    if (previous === null || list === null) {
      return;
    }
    for (const child of [...list.children]) {
      const element = child as HTMLElement;
      const id = element.dataset["id"];
      const before = id === undefined ? undefined : previous.get(id);
      if (before === undefined) {
        continue;
      }
      const after = element.getBoundingClientRect();
      const delta = before.top - after.top;
      if (delta === 0 || typeof element.animate !== "function") {
        continue;
      }
      element.animate([{ transform: `translateY(${delta}px)` }, { transform: "translateY(0)" }], {
        duration: 180,
        easing: "ease",
      });
    }
  });

  const liveId = `wqf-${question.id}-ordering-live`;
  const correctPositions = result?.details?.correctPositions ?? [];

  return (
    <fieldset class="wqf-question wqf-question--ordering" disabled={disabled}>
      <legend class="wqf-question__prompt">
        <RichContent html={question.prompt} />
      </legend>
      <ol ref={listRef} class="wqf-ordering" aria-describedby={liveId}>
        {presented.map((item, index) => {
          const isCorrectPosition =
            showCorrectAnswer && result !== undefined && correctPositions.includes(index);
          const isWrongPosition =
            showCorrectAnswer && result !== undefined && !correctPositions.includes(index);
          return (
            <li
              key={item.id}
              data-id={item.id}
              class={`wqf-ordering__item${isCorrectPosition ? " wqf-ordering__item--correct" : ""}${isWrongPosition ? " wqf-ordering__item--incorrect" : ""}`}
            >
              <span class="wqf-ordering__position" aria-hidden="true">
                {index + 1}
              </span>
              <RichContent html={item.text} class="wqf-ordering__text" />
              <span class="wqf-ordering__controls">
                <button
                  type="button"
                  class="wqf-ordering__button"
                  disabled={index === 0}
                  aria-label={`Move "${htmlToText(item.text)}" up to position ${index}`}
                  onClick={() => {
                    move(index, -1);
                  }}
                >
                  ↑
                </button>
                <button
                  type="button"
                  class="wqf-ordering__button"
                  disabled={index === presented.length - 1}
                  aria-label={`Move "${htmlToText(item.text)}" down to position ${index + 2}`}
                  onClick={() => {
                    move(index, 1);
                  }}
                >
                  ↓
                </button>
              </span>
            </li>
          );
        })}
      </ol>
      <p id={liveId} class="wqf-visually-hidden" aria-live="polite">
        {announcement}
      </p>
    </fieldset>
  );
}
