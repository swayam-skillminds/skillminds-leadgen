/// <reference types="vitest/config" />
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { PRODUCT_NAME } from "./src/brand/name.ts";

// The built UI ships inside the Python package (UI-1 packaging route): FastAPI serves
// leadscraper/webui/ at /, so pip and Docker users never need Node. The folder is
// gitignored; CI and the Dockerfile build it before packaging.
const OUT_DIR = fileURLToPath(new URL("../leadscraper/webui", import.meta.url));

// The API a dev server proxies to (`python -m leadscraper api`).
const API = process.env.FIELDBOOK_API ?? "http://127.0.0.1:8000";

/** index.html takes the product name from the one constant (A.3). */
function productName(): Plugin {
  return {
    name: "fieldbook-product-name",
    transformIndexHtml: (html) => html.replaceAll("%PRODUCT_NAME%", PRODUCT_NAME),
  };
}

/** Preload the two Latin faces the first viewport is set in (Playfair Display for the headline,
 * Atkinson for the lead), so they don't wait for the stylesheet to discover them. */
const FIRST_VIEWPORT_FONTS = [/playfair-display-latin-wght-normal.*\.woff2$/, /atkinson-hyperlegible-next-latin-wght-normal.*\.woff2$/];

function preloadFirstViewportFonts(): Plugin {
  return {
    name: "fieldbook-preload-fonts",
    apply: "build",
    transformIndexHtml(html, ctx) {
      const files = Object.keys(ctx.bundle ?? {});
      const links = FIRST_VIEWPORT_FONTS.map((pattern) => files.find((file) => pattern.test(file)))
        .filter(Boolean)
        .map((font) => `  <link rel="preload" href="/${font}" as="font" type="font/woff2" crossorigin />\n`)
        .join("");
      return html.replace("</head>", `${links}  </head>`);
    },
  };
}

/** Brotli and gzip copies beside each built asset (R-1). FastAPI serves the one the browser
 * accepts (api/app.py), so the app ships compressed without a compression middleware. */
function precompress(): Plugin {
  return {
    name: "fieldbook-precompress",
    apply: "build",
    closeBundle() {
      const assets = join(OUT_DIR, "assets");
      for (const name of readdirSync(assets)) {
        if (!/\.(js|css|svg|json)$/.test(name)) continue;
        const path = join(assets, name);
        const source = readFileSync(path);
        if (statSync(path).size < 1024) continue;
        const br = brotliCompressSync(source, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } });
        const gz = gzipSync(source, { level: 9 });
        if (br.length < source.length) writeFileSync(`${path}.br`, br);
        if (gz.length < source.length) writeFileSync(`${path}.gz`, gz);
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), productName(), preloadFirstViewportFonts(), precompress()],
  build: {
    outDir: OUT_DIR,
    emptyOutDir: true,
  },
  server: {
    proxy: {
      "/api": { target: API },
      "/health": { target: API },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    css: false,
    testTimeout: 15_000, // axe over a whole page takes seconds under a parallel run
  },
});
