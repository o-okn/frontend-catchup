import { fileURLToPath } from "node:url";
import solid from "vite-plugin-solid";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [solid()],
  resolve: {
    conditions: ["development", "browser"],
    // tsconfig の paths（~/* → ./src/*）と同じ。solidStart() のプラグインを通さないテストでも使えるように
    alias: { "~": fileURLToPath(new URL("./src", import.meta.url)) }
  }
});
