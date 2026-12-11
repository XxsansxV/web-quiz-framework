import { render } from "preact";
import type { CompiledQuiz } from "../../schema";
import { QuizApp } from "../components/QuizApp";
import { SharedResultView } from "../components/SharedResultView";
import { createMessages, MessagesProvider, type UiMessagesConfig } from "../i18n";
import { sharedResultFromHash } from "../share";
import { setStorageNamespace } from "../storage";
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
const ui = readEmbeddedJson<UiMessagesConfig>("wqf-ui-data");
setStorageNamespace(ui?.storageNamespace ?? "");
const shared = sharedResultFromHash(location.hash);
if (root !== null && quiz !== undefined) {
  render(
    <MessagesProvider messages={createMessages(ui?.messages)}>
      {shared !== undefined && shared.quiz === quiz.slug ? (
        <SharedResultView quiz={quiz} result={shared} />
      ) : (
        <QuizApp quiz={quiz} />
      )}
    </MessagesProvider>,
    root,
  );
}
