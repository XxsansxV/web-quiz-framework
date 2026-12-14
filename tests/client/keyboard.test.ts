// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import {
  isHelpShortcut,
  isPreviousShortcut,
  isPrimaryShortcut,
  isTextEntry,
} from "../../src/client/components/quiz/keyboard";

function key(init: KeyboardEventInit, target: EventTarget = document.body): KeyboardEvent {
  const event = new KeyboardEvent("keydown", init);
  Object.defineProperty(event, "target", { value: target });
  return event;
}

describe("keyboard shortcuts", () => {
  const textarea = document.createElement("textarea");
  const text = document.createElement("input");
  const radio = Object.assign(document.createElement("input"), { type: "radio" });

  it("uses Ctrl or Cmd + Enter for the main action, anywhere", () => {
    expect(isPrimaryShortcut(key({ key: "Enter", ctrlKey: true }))).toBe(true);
    expect(isPrimaryShortcut(key({ key: "Enter", metaKey: true }, textarea))).toBe(true);
    expect(isPrimaryShortcut(key({ key: "Enter" }))).toBe(false);
    expect(isPrimaryShortcut(key({ key: "Enter", ctrlKey: true, shiftKey: true }))).toBe(false);
  });

  it("keeps Shift + Enter as a line break in a textarea", () => {
    expect(isPreviousShortcut(key({ key: "Enter", shiftKey: true }))).toBe(true);
    expect(isPreviousShortcut(key({ key: "Enter", shiftKey: true }, text))).toBe(true);
    expect(isPreviousShortcut(key({ key: "Enter", shiftKey: true }, textarea))).toBe(false);
    expect(isPreviousShortcut(key({ key: "Enter", shiftKey: true, ctrlKey: true }, textarea))).toBe(
      true,
    );
  });

  it("opens the list with ? except while typing", () => {
    expect(isHelpShortcut(key({ key: "?" }))).toBe(true);
    expect(isHelpShortcut(key({ key: "?" }, radio))).toBe(true);
    expect(isHelpShortcut(key({ key: "?" }, text))).toBe(false);
    expect(isHelpShortcut(key({ key: "?" }, textarea))).toBe(false);
  });

  it("treats radios and checkboxes as controls, not text boxes", () => {
    expect(isTextEntry(radio)).toBe(false);
    expect(isTextEntry(text)).toBe(true);
    expect(isTextEntry(document.createElement("select"))).toBe(true);
  });
});
