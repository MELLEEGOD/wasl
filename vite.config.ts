import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
let buildAssets: string[] = [];
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "version-offline-shell",
      apply: "build",
      generateBundle(_options, bundle) {
        buildAssets = Object.keys(bundle)
          .filter((name) => name !== "index.html")
          .sort();
      },
      async closeBundle() {
        const html = await readFile("dist/index.html", "utf8");
        const worker = await readFile("public/sw.js", "utf8");
        const fontCss = await readFile("public/fonts/fonts.css", "utf8");
        const sources = await Promise.all(
          buildAssets.map((name) => readFile(`dist/${name}`)),
        );
        const digest = createHash("sha256").update(html + worker + fontCss);
        for (const source of sources) digest.update(source);
        const version = digest.digest("hex").slice(0, 12);
        const precache = "const BUILD_ASSETS = [];";
        if (!worker.includes(precache))
          throw new Error("Offline asset injection marker missing");
        await writeFile(
          "dist/sw.js",
          worker
            .replace("wasl-v1", `wasl-${version}`)
            .replace(
              precache,
              `const BUILD_ASSETS = ${JSON.stringify(buildAssets.map((name) => `/${name}`))};`,
            ),
        );
      },
    },
  ],
  build: { chunkSizeWarningLimit: 750 },
});
