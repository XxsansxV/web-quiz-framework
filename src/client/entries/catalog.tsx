import { render } from "preact";
import { CatalogApp, type CatalogData } from "../components/CatalogApp";
import { createMessages, MessagesProvider, type UiMessagesConfig } from "../i18n";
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
const data = readEmbeddedJson<CatalogData>("wqf-catalog-data");
const ui = readEmbeddedJson<UiMessagesConfig>("wqf-ui-data");
setStorageNamespace(ui?.storageNamespace ?? "");
if (root !== null && data !== undefined) {
  render(
    <MessagesProvider messages={createMessages(ui?.messages)}>
      <CatalogApp data={data} />
    </MessagesProvider>,
    root,
  );
}
