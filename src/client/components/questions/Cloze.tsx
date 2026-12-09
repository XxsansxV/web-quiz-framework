import type { JSX } from "preact";
import type { CompiledClozeQuestion } from "../../../schema";
import { useTranslate } from "../../i18n";
import { RichContent } from "../RichContent";
import type { QuestionComponentProps } from "./types";

/** Fill-in-the-blank template: compiled segments interleaved with text inputs. */
export function Cloze({
  question,
  answer,
  onChange,
  disabled,
}: QuestionComponentProps<CompiledClozeQuestion>): JSX.Element {
  const t = useTranslate();
  const responses = answer?.type === "cloze" ? answer.responses : {};
  const setResponse = (blankId: string, value: string): void => {
    onChange({ type: "cloze", responses: { ...responses, [blankId]: value } });
  };

  let blankNumber = 0;
  return (
    <fieldset class="wqf-question wqf-question--cloze" disabled={disabled}>
      <legend class="wqf-question__prompt">{t("question.fillBlanks")}</legend>
      <div class="wqf-cloze">
        {question.segments.map((segment, index) => {
          const blankId = question.blankIds[index];
          if (blankId === undefined) {
            return <RichContent key={`segment-${index}`} html={segment} class="wqf-cloze__text" />;
          }
          blankNumber += 1;
          const blank = question.blanks.find((entry) => entry.id === blankId);
          return (
            <span key={`blank-${index}`} class="wqf-cloze__group">
              <RichContent html={segment} class="wqf-cloze__text" />
              <input
                class="wqf-cloze__input"
                type="text"
                value={responses[blankId] ?? ""}
                placeholder={blank?.placeholder ?? ""}
                aria-label={t("question.blank", { number: blankNumber, name: blankId })}
                data-wqf-nav="options"
                autoComplete="off"
                onInput={(event) => {
                  setResponse(blankId, event.currentTarget.value);
                }}
              />
            </span>
          );
        })}
      </div>
    </fieldset>
  );
}
