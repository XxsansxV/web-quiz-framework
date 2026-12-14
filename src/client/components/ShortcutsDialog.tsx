import { Fragment, type JSX } from "preact";
import { useTranslate, type MessageKey, type Translate } from "../i18n";
import { Icon } from "./Icon";
import { DialogHeader, Modal } from "./Modal";

/** True on Apple platforms, where the shortcuts use ⌘ instead of Ctrl. */
export function isApplePlatform(): boolean {
  if (typeof navigator === "undefined") {
    return false;
  }
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
    navigator.platform;
  return /mac|iphone|ipad|ipod/i.test(platform);
}

type KeyName = "mod" | "shift" | "alt" | "enter" | "space" | "escape";

/** One key: a named key (translated, or a symbol on Apple) or a literal. */
function keyLabel(key: KeyName | string, t: Translate, apple: boolean): string {
  switch (key) {
    case "mod":
      return apple ? "⌘" : t("keys.ctrl");
    case "shift":
      return apple ? "⇧" : t("keys.shift");
    case "alt":
      return apple ? "⌥" : t("keys.alt");
    case "enter":
      return t("keys.enter");
    case "space":
      return t("keys.space");
    case "escape":
      return t("keys.escape");
    default:
      return key;
  }
}

/** A combination such as Ctrl + Enter. */
function Combo({ keys, apple }: { keys: string[]; apple: boolean }): JSX.Element {
  const t = useTranslate();
  return (
    <span class="wqf-shortcuts__combo">
      {keys.map((key, index) => (
        <Fragment key={key}>
          {index > 0 && <span aria-hidden="true"> + </span>}
          <kbd>{keyLabel(key, t, apple)}</kbd>
        </Fragment>
      ))}
    </span>
  );
}

interface ShortcutRow {
  /** Alternatives (shown as "a / b"), or a range when `range` is set. */
  combos: string[][];
  range?: boolean;
  action: MessageKey;
}

const QUIZ_ROWS: ShortcutRow[] = [
  { combos: [["mod", "enter"]], action: "shortcuts.primary" },
  { combos: [["shift", "enter"]], action: "shortcuts.previous" },
  { combos: [["mod", "shift", "enter"]], action: "shortcuts.previousInText" },
  { combos: [["1"], ["9"]], range: true, action: "shortcuts.choose" },
  { combos: [["↑"], ["↓"]], action: "shortcuts.move" },
  {
    combos: [
      ["alt", "↑"],
      ["alt", "↓"],
    ],
    action: "shortcuts.reorder",
  },
  { combos: [["space"]], action: "shortcuts.reveal" },
  { combos: [["1"], ["4"]], range: true, action: "shortcuts.rate" },
  { combos: [["?"]], action: "shortcuts.help" },
  { combos: [["escape"]], action: "shortcuts.close" },
];

export interface ShortcutsDialogProps {
  onClose: () => void;
}

/** The keyboard shortcuts list, opened with `?` or from Settings. */
export function ShortcutsDialog({ onClose }: ShortcutsDialogProps): JSX.Element {
  const t = useTranslate();
  const apple = isApplePlatform();
  return (
    <Modal labelledBy="wqf-shortcuts-title" class="wqf-shortcuts" onClose={onClose}>
      <DialogHeader
        titleId="wqf-shortcuts-title"
        title={t("shortcuts.title")}
        closeLabel={t("shortcuts.closeDialog")}
        onClose={onClose}
        closeIcon={<Icon name="close" />}
      />
      <table class="wqf-shortcuts__table">
        <thead>
          <tr>
            <th scope="col">{t("shortcuts.keys")}</th>
            <th scope="col">{t("shortcuts.action")}</th>
          </tr>
        </thead>
        <tbody>
          {QUIZ_ROWS.map((row) => (
            <tr key={row.action}>
              <th scope="row">
                {row.combos.map((combo, index) => (
                  <Fragment key={combo.join("+")}>
                    {index > 0 && (
                      <span class="wqf-shortcuts__or">{row.range === true ? "–" : " / "}</span>
                    )}
                    <Combo keys={combo} apple={apple} />
                  </Fragment>
                ))}
              </th>
              <td>{t(row.action)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}

/** "Press ? for keyboard shortcuts", with the key in a `<kbd>`. */
export function ShortcutsHint(): JSX.Element {
  const t = useTranslate();
  const marker = "\u0000";
  const [before = "", after = ""] = t("shortcuts.hint", { key: marker }).split(marker);
  return (
    <p class="wqf-shortcuts-hint">
      {before}
      <kbd>?</kbd>
      {after}
    </p>
  );
}
