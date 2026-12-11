import type { JSX } from "preact";
import type { Answer } from "../../../engine";
import type { CompiledQuestion } from "../../../schema";
import { LongAnswer } from "./LongAnswer";
import { Matching } from "./Matching";
import { MultiSelect } from "./MultiSelect";
import { initialOrdering, Ordering } from "./Ordering";
import { ShortAnswer } from "./ShortAnswer";
import { SingleChoice } from "./SingleChoice";
import { TerminalOutput } from "./TerminalOutput";
import { TrueFalse } from "./TrueFalse";
import { Cloze } from "./Cloze";
import type { QuestionComponentProps } from "./types";

export type { QuestionComponentProps } from "./types";

/** Renders the component matching a compiled question's type. */
export function QuestionView(props: QuestionComponentProps<CompiledQuestion>): JSX.Element {
  const { question } = props;
  switch (question.type) {
    case "single-choice":
      return <SingleChoice {...props} question={question} />;
    case "multi-select":
      return <MultiSelect {...props} question={question} />;
    case "true-false":
      return <TrueFalse {...props} question={question} />;
    case "short-answer":
      return <ShortAnswer {...props} question={question} />;
    case "long-answer":
      return <LongAnswer {...props} question={question} />;
    case "ordering":
      return <Ordering {...props} question={question} />;
    case "matching":
      return <Matching {...props} question={question} />;
    case "terminal-output":
      return <TerminalOutput {...props} question={question} />;
    case "cloze":
      return <Cloze {...props} question={question} />;
  }
}

/**
 * The answer a question already shows before the learner touches it, if any:
 * an ordering question can be checked in its presented order.
 */
export function initialAnswer(question: CompiledQuestion, seed: string): Answer | undefined {
  return question.type === "ordering" ? initialOrdering(question, seed) : undefined;
}
