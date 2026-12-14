import type { TargetedKeyboardEvent } from "preact";

/** Selector for the first control to focus when a question is shown. */
export const FIRST_CONTROL =
  "[data-wqf-nav]:not([disabled]), .wqf-text-input:not([disabled]), .wqf-textarea, .wqf-select:not([disabled]), .wqf-ordering__button:not([disabled])";

/**
 * Buttons a shortcut can press carry `data-wqf-key`: `primary` (the screen's
 * main action: Start, Finish in the confirmation, Show answer, …) and
 * `check` (Check answer on a question card).
 */
export const KEY_ATTRIBUTE = "data-wqf-key";

/** `aria-keyshortcuts` values, announced by screen readers. */
export const PRIMARY_KEYS = "Control+Enter Meta+Enter";
export const PREVIOUS_KEYS = "Shift+Enter";

type KeyEvent = Pick<
  KeyboardEvent,
  "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey" | "target" | "isComposing"
>;

/** Text boxes, selects, and editable regions: plain keys type there. */
export function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  if (target instanceof HTMLInputElement) {
    return !["radio", "checkbox", "button", "submit", "reset", "range", "color", "file"].includes(
      target.type,
    );
  }
  return (
    target.closest("textarea, select, [contenteditable]:not([contenteditable='false'])") !== null
  );
}

/** Ctrl/Cmd + Enter: the main action of the current screen. */
export function isPrimaryShortcut(event: KeyEvent): boolean {
  return (
    event.key === "Enter" &&
    (event.ctrlKey || event.metaKey) &&
    !event.shiftKey &&
    !event.altKey &&
    !event.isComposing
  );
}

/**
 * Shift + Enter: the previous question. In a multi-line text box Shift + Enter
 * adds a line break, so there it takes Ctrl/Cmd + Shift + Enter.
 */
export function isPreviousShortcut(event: KeyEvent): boolean {
  if (event.key !== "Enter" || !event.shiftKey || event.altKey || event.isComposing) {
    return false;
  }
  const inTextarea =
    event.target instanceof HTMLElement && event.target.closest("textarea") !== null;
  return event.ctrlKey || event.metaKey || !inTextarea;
}

/** `?` outside text boxes: the keyboard shortcuts list. */
export function isHelpShortcut(event: KeyEvent): boolean {
  return (
    event.key === "?" &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    !isTextEntry(event.target)
  );
}

function isVisible(element: HTMLElement): boolean {
  // getClientRects is empty for display: none (and in jsdom, where layout
  // is not computed, the hidden attribute is the only signal).
  return !element.hidden && element.closest("[hidden]") === null;
}

/** Presses the enabled, visible `[data-wqf-key=key]` button in `scope`, if any. */
export function pressKey(scope: ParentNode, key: "primary" | "check"): boolean {
  const button = [...scope.querySelectorAll<HTMLElement>(`[${KEY_ATTRIBUTE}="${key}"]`)].find(
    (element) => !element.hasAttribute("disabled") && isVisible(element),
  );
  if (button === undefined) {
    return false;
  }
  button.click();
  return true;
}

/** 1–9 without modifiers, outside text boxes: choose an option. */
export function isChoiceShortcut(event: KeyEvent): boolean {
  return (
    /^[1-9]$/.test(event.key) &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    !isTextEntry(event.target)
  );
}

/** Chooses (focuses and clicks) the option numbered `digit` in `card`. */
export function chooseByDigit(card: ParentNode, digit: string): boolean {
  const control = choiceControls(card)[Number(digit) - 1];
  if (control === undefined) {
    return false;
  }
  control.focus();
  control.click();
  return true;
}

export interface QuestionKeyActions {
  index: number;
  questionCount: number;
  navigate: (index: number) => void;
  /** Finishing from the last question (asks first when anything is open). */
  finish: () => void;
}

/**
 * Ctrl/Cmd + Enter on a question: Check answer while it is offered and an
 * answer is given, otherwise the next question, or Finish on the last one.
 * The same steps as the card's highlighted button, so the shortcut never
 * does something the screen doesn't show.
 */
export function runQuestionPrimary(card: ParentNode, actions: QuestionKeyActions): void {
  if (pressKey(card, "check")) {
    return;
  }
  if (actions.index < actions.questionCount - 1) {
    actions.navigate(actions.index + 1);
  } else {
    actions.finish();
  }
}

/**
 * What a digit can choose, in the order shown: option radios and checkboxes,
 * rubric criteria, and `[data-wqf-choice]` buttons (self-assessment ratings).
 */
function choiceControls(card: ParentNode): HTMLElement[] {
  return [
    ...card.querySelectorAll<HTMLElement>(
      'input[type="radio"][data-wqf-nav], input[type="checkbox"][data-wqf-nav], [data-wqf-choice]',
    ),
  ].filter((control) => !control.hasAttribute("disabled"));
}

/**
 * Keyboard model for a question card:
 * - Ctrl/Cmd + Enter: check, then next, then finish (`runQuestionPrimary`);
 * - Shift + Enter (Ctrl/Cmd + Shift + Enter in a text box): previous question;
 * - 1–9: choose that option (toggle it on multi-select), outside text boxes;
 * - Up/Down arrows: move focus within a group of options or cards;
 * - Enter on a focused option: select it (never grades).
 *
 * Without `actions` (the self-review stage) the navigation shortcuts are
 * left to the page.
 */
export function handleQuestionKeyDown(
  event: TargetedKeyboardEvent<HTMLElement>,
  actions: QuestionKeyActions | undefined,
): void {
  if (event.defaultPrevented) {
    return;
  }
  if (actions !== undefined && isPrimaryShortcut(event)) {
    event.preventDefault();
    runQuestionPrimary(event.currentTarget, actions);
    return;
  }
  if (actions !== undefined && isPreviousShortcut(event)) {
    event.preventDefault();
    if (actions.index > 0) {
      actions.navigate(actions.index - 1);
    }
    return;
  }

  const target = event.target;
  if (!(target instanceof HTMLElement)) {
    return;
  }

  if (isChoiceShortcut(event)) {
    if (chooseByDigit(event.currentTarget, event.key)) {
      event.preventDefault();
    }
    return;
  }

  if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !event.altKey) {
    const group = target.dataset["wqfNav"];
    if (group === undefined) {
      return;
    }
    const items = [
      ...event.currentTarget.querySelectorAll<HTMLElement>(`[data-wqf-nav="${group}"]`),
    ].filter((element) => !element.hasAttribute("disabled"));
    const currentIndex = items.indexOf(target);
    if (currentIndex < 0) {
      return;
    }
    const next = items[event.key === "ArrowDown" ? currentIndex + 1 : currentIndex - 1];
    if (next !== undefined) {
      event.preventDefault();
      next.focus();
    }
    return;
  }

  if (
    event.key === "Enter" &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey &&
    !event.altKey &&
    target instanceof HTMLInputElement &&
    (target.type === "radio" || target.type === "checkbox")
  ) {
    event.preventDefault();
    // Enter mirrors a click: selects a radio, toggles a checkbox. Grading is
    // always an explicit action (Check answer, or Ctrl/Cmd + Enter).
    target.click();
  }
}
