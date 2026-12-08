import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

/**
 * Prebuilds the browser client that ships inside the npm package (`client/`).
 * The generator copies these assets into each built site.
 */
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  base: "./",
  logLevel: "silent",
  build: {
    outDir: "client",
    emptyOutDir: true,
    manifest: true,
    assetsDir: ".",
    rollupOptions: {
      input: {
        catalog: fileURLToPath(new URL("src/client/entries/catalog.tsx", import.meta.url)),
        quiz: fileURLToPath(new URL("src/client/entries/quiz.tsx", import.meta.url)),
      },
    },
  },
});
