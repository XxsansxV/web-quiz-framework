import { defineConfig } from "tsup";

/** Embeddable client/engine/schema library (ESM + type declarations). */
export default defineConfig({
  entry: {
    index: "src/client/index.ts",
    "engine/index": "src/engine/public.ts",
    "schema/index": "src/schema/public.ts",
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
