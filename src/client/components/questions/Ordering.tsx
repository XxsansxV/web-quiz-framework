import type { JSX, TargetedPointerEvent } from "preact";
import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { resolveCorrectOrder, shuffleOrderingItems } from "../../../engine";
import type { Answer } from "../../../engine";
import type { CompiledOrderingQuestion } from "../../../schema";
import { useTranslate } from "../../i18n";
import { Icon } from "../Icon";
import { htmlToText, RichContent } from "../RichContent";
import { QuestionFrame } from "./Frame";
import type { QuestionComponentProps } from "./types";

/** The order a learner first sees (deterministic per quiz seed and question). */
export function initialOrdering(question: CompiledOrderingQuestion, seed: string): Answer {
  return {
    type: "ordering",
    order: shuffleOrderingItems(
      question.items,
      resolveCorrectOrder(question),
      `${seed}:${question.id}`,
    ).map((item) => item.id),
  };
}

/** Keyboard-operable ordering list with move buttons plus pointer drag-and-drop. */
export function Ordering({
  question,
  answer,
  onChange,
  result,
  disabled,
  showCorrectAnswer,
  seed,
}: QuestionComponentProps<CompiledOrderingQuestion>): JSX.Element {
  const t = useTranslate();
  const [announcement, setAnnouncement] = useState("");
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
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

  const commitOrder = (next: typeof presented, message: string): void => {
    const list = listRef.current;
    if (list !== null) {
      previousRects.current = new Map(
        [...list.children].map((child) => [
          (child as HTMLElement).dataset["id"] ?? "",
          child.getBoundingClientRect(),
        ]),
      );
    }
    onChange({ type: "ordering", order: next.map((item) => item.id) });
    setAnnouncement(message);
  };

  const move = (index: number, direction: -1 | 1): void => {
    const target = index + direction;
    const current = presented[index];
    const other = presented[target];
    if (current === undefined || other === undefined) {
      return;
    }
    const next = [...presented];
    next[index] = other;
    next[target] = current;
    commitOrder(
      next,
      `Moved "${htmlToText(current.text)}" to position ${target + 1} of ${next.length}`,
    );
  };

  const handlePointerDown = (event: TargetedPointerEvent<HTMLSpanElement>, index: number): void => {
    if (disabled || event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragIndex(index);
    setDropIndex(index);
  };

  const handlePointerMove = (event: TargetedPointerEvent<HTMLSpanElement>): void => {
    if (dragIndex === null) {
      return;
    }
    const list = listRef.current;
    if (list === null) {
      return;
    }
    let target = dragIndex;
    [...list.children].forEach((child, index) => {
      const rect = child.getBoundingClientRect();
      if (event.clientY >= rect.top && event.clientY <= rect.bottom) {
        target = index;
      }
    });
    setDropIndex(target);
  };

  const resetDrag = (): void => {
    setDragIndex(null);
    setDropIndex(null);
  };

  const handlePointerUp = (): void => {
    const from = dragIndex;
    const to = dropIndex;
    resetDrag();
    if (from === null || to === null || from === to) {
      return;
    }
    const next = [...presented];
    const [moved] = next.splice(from, 1);
    if (moved === undefined) {
      return;
    }
    next.splice(to, 0, moved);
    commitOrder(next, `Moved "${htmlToText(moved.text)}" to position ${to + 1} of ${next.length}`);
  };

  // FLIP animation: items slide from their old position to the new one.
  useLayoutEffect(() => {
    const previous = previousRects.current;
    previousRects.current = null;
    const list = listRef.current;
    if (previous === null || list === null) {
      return;
    }
    if (
      typeof matchMedia !== "undefined" &&
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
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
  const graded = showCorrectAnswer && result !== undefined;
  const solution = useMemo(() => resolveCorrectOrder(question), [question]);
  const editable = disabled !== true;

  return (
    <QuestionFrame question={question} disabled={disabled}>
      {editable && <p class="wqf-question__instruction">{t("question.orderingInstruction")}</p>}
      <ol ref={listRef} class="wqf-ordering" aria-describedby={liveId}>
        {presented.map((item, index) => {
          const isCorrectPosition = graded && correctPositions.includes(index);
          const isWrongPosition = graded && !correctPositions.includes(index);
          const classes = [
            "wqf-ordering__item",
            isCorrectPosition ? "wqf-ordering__item--correct" : "",
            isWrongPosition ? "wqf-ordering__item--incorrect" : "",
            dragIndex === index ? "wqf-ordering__item--dragging" : "",
            dropIndex === index && dragIndex !== index ? "wqf-ordering__item--drop-target" : "",
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <li
              key={item.id}
              data-id={item.id}
              data-wqf-nav="ordering"
              tabIndex={disabled ? -1 : 0}
              class={classes}
              data-wqf-status={
                isCorrectPosition ? "correct" : isWrongPosition ? "incorrect" : undefined
              }
              onKeyDown={(event) => {
                if (!editable || !event.altKey) {
                  return;
                }
                if (event.key === "ArrowUp") {
                  event.preventDefault();
                  move(index, -1);
                } else if (event.key === "ArrowDown") {
                  event.preventDefault();
                  move(index, 1);
                }
              }}
            >
              {editable && (
                <span
                  class="wqf-ordering__handle"
                  aria-hidden="true"
                  title={t("question.dragHandle")}
                  onPointerDown={(event) => handlePointerDown(event, index)}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={resetDrag}
                >
                  <Icon name="grip" />
                </span>
              )}
              <span class="wqf-ordering__position" aria-hidden="true">
                {index + 1}
              </span>
              <span class="wqf-ordering__body">
                <RichContent html={item.text} class="wqf-ordering__text" />
                {isCorrectPosition && (
                  <span class="wqf-status-label" data-wqf-status="correct">
                    <Icon name="check" />
                    {t("question.correctPosition")}
                  </span>
                )}
                {isWrongPosition && (
                  <span class="wqf-status-label" data-wqf-status="incorrect">
                    <Icon name="close" />
                    {t("question.shouldBe", { position: solution.indexOf(item.id) + 1 })}
                  </span>
                )}
              </span>
              {editable && (
                <span class="wqf-ordering__controls">
                  <button
                    type="button"
                    class="wqf-ordering__button"
                    disabled={index === 0}
                    aria-label={t("question.moveUp", {
                      item: htmlToText(item.text),
                      position: index,
                    })}
                    onClick={() => {
                      move(index, -1);
                    }}
                  >
                    <Icon name="arrow-up" />
                  </button>
                  <button
                    type="button"
                    class="wqf-ordering__button"
                    disabled={index === presented.length - 1}
                    aria-label={t("question.moveDown", {
                      item: htmlToText(item.text),
                      position: index + 2,
                    })}
                    onClick={() => {
                      move(index, 1);
                    }}
                  >
                    <Icon name="arrow-down" />
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <p id={liveId} class="wqf-visually-hidden" aria-live="polite">
        {announcement}
      </p>
    </QuestionFrame>
  );
}
