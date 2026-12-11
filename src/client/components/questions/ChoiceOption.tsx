import type { JSX } from "preact";
import { RichContent } from "../RichContent";
import { StatusLabel, type ChoiceStatus } from "./Frame";

export interface ChoiceOptionProps {
  inputId: string;
  type: "radio" | "checkbox";
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  status: ChoiceStatus | undefined;
  missedLabel?: "correctAnswer" | "missed";
  /** Rich option text (compiled HTML)... */
  html?: string;
  /** ...or a plain label (true/false). */
  text?: string;
  pill?: boolean;
}

/** One whole-card radio/checkbox option, with its graded status when known. */
export function ChoiceOption({
  inputId,
  type,
  name,
  value,
  checked,
  onChange,
  status,
  missedLabel,
  html,
  text,
  pill = false,
}: ChoiceOptionProps): JSX.Element {
  return (
    <label
      for={inputId}
      class={`wqf-option${pill ? " wqf-option--pill" : ""}${status === "correct" || status === "missed" ? " wqf-option--correct" : ""}${status === "incorrect" ? " wqf-option--incorrect" : ""}`}
      data-wqf-status={status}
    >
      <input
        id={inputId}
        type={type}
        name={name}
        value={value}
        data-wqf-nav="options"
        checked={checked}
        onChange={onChange}
      />
      <span class="wqf-option__body">
        {html === undefined ? (
          <span class="wqf-option__label">{text}</span>
        ) : (
          <RichContent html={html} class="wqf-option__text" />
        )}
        {status !== undefined && <StatusLabel status={status} missedLabel={missedLabel} />}
      </span>
    </label>
  );
}
