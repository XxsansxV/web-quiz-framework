import { render } from "preact";
import { CatalogApp, type CatalogData } from "../components/CatalogApp";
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
if (root !== null && data !== undefined) {
  render(<CatalogApp data={data} />, root);
}
