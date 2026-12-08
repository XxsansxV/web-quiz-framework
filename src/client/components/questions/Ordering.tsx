import type { JSX, TargetedDragEvent } from "preact";
import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { resolveCorrectOrder, shuffleOrderingItems } from "../../../engine";
import type { CompiledOrderingQuestion } from "../../../schema";
import { useTranslate } from "../../i18n";
import { htmlToText, RichContent } from "../RichContent";
import type { QuestionComponentProps } from "./types";

type DragEvent = TargetedDragEvent<HTMLLIElement>;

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

  const handleDragStart = (event: DragEvent, index: number): void => {
    setDragIndex(index);
    if (event.dataTransfer !== null) {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", String(index));
    }
  };

  const handleDragOver = (event: DragEvent, index: number): void => {
    if (dragIndex === null) {
      return;
    }
    event.preventDefault();
    if (event.dataTransfer !== null) {
      event.dataTransfer.dropEffect = "move";
    }
    setDropIndex(index);
  };

  const handleDrop = (event: DragEvent, index: number): void => {
    event.preventDefault();
    const from = dragIndex;
    setDragIndex(null);
    setDropIndex(null);
    if (from === null || from === index) {
      return;
    }
    const next = [...presented];
    const [moved] = next.splice(from, 1);
    if (moved === undefined) {
      return;
    }
    next.splice(index, 0, moved);
    commitOrder(
      next,
      `Moved "${htmlToText(moved.text)}" to position ${index + 1} of ${next.length}`,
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
      <p class="wqf-question__instruction">{t("question.orderingInstruction")}</p>
      <ol ref={listRef} class="wqf-ordering" aria-describedby={liveId}>
        {presented.map((item, index) => {
          const isCorrectPosition =
            showCorrectAnswer && result !== undefined && correctPositions.includes(index);
          const isWrongPosition =
            showCorrectAnswer && result !== undefined && !correctPositions.includes(index);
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
              draggable={!disabled}
              onKeyDown={(event) => {
                if (event.key === "ArrowLeft") {
                  event.preventDefault();
                  move(index, -1);
                } else if (event.key === "ArrowRight") {
                  event.preventDefault();
                  move(index, 1);
                }
              }}
              onDragStart={(event) => handleDragStart(event, index)}
              onDragOver={(event) => handleDragOver(event, index)}
              onDrop={(event) => handleDrop(event, index)}
              onDragEnd={() => {
                setDragIndex(null);
                setDropIndex(null);
              }}
            >
              <span
                class="wqf-ordering__handle"
                aria-hidden="true"
                title={t("question.dragHandle")}
              >
                ⠿
              </span>
              <span class="wqf-ordering__position" aria-hidden="true">
                {index + 1}
              </span>
              <RichContent html={item.text} class="wqf-ordering__text" />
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
                  ↑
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
