import { render } from "preact";
import type { CompiledQuiz } from "../../schema";
import { QuizApp } from "../components/QuizApp";
import "../styles/index.css";

function readEmbeddedJson<T>(id: string): T | undefined {
  const element = document.getElementById(id);
  if (element?.textContent === null || element?.textContent === undefined) {
    return undefined;
  }
  try {
    return JSON.parse(element.textContent) as T;
  } catch {
    return undefined;
  }
}

const root = document.getElementById("wqf-root");
const quiz = readEmbeddedJson<CompiledQuiz>("wqf-quiz-data");
if (root !== null && quiz !== undefined) {
  render(<QuizApp quiz={quiz} />, root);
}
