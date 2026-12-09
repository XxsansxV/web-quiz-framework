import { defineConfig } from "tsup";

/** Embeddable client/engine/schema library (ESM + type declarations). */
export default defineConfig({
  entry: {
    index: "src/client/index.ts",
    "engine/index": "src/engine/index.ts",
    "schema/index": "src/schema/index.ts",
  },
  outDir: "lib",
  format: ["esm"],
  target: "es2022",
  platform: "neutral",
  dts: true,
  sourcemap: true,
  clean: true,
  splitting: false,
  treeshake: true,
});
