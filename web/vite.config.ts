/// <reference types="vitest/config" />
import { fileURLToPath } from "node:url";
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

export default defineConfig({
  plugins: [react(), tailwindcss(), productName()],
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
  },
});
