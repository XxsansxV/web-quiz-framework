#!/usr/bin/env node
import { copyFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const clientDir = fileURLToPath(new URL("../client/", import.meta.url));
const css = readdirSync(clientDir).find(
  (name) => name.startsWith("styles-") && name.endsWith(".css"),
);
if (css === undefined) {
  throw new Error("No built stylesheet found in client/; run build:client first");
}
copyFileSync(join(clientDir, css), fileURLToPath(new URL("../lib/styles.css", import.meta.url)));
console.log(`Copied ${css} to lib/styles.css`);
