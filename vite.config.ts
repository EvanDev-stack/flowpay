// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { findProductionMswModules } from "./src/mocks/production-guard";

const mswWorkerPath = fileURLToPath(new URL("./src/mocks/mockServiceWorker.js", import.meta.url));

const developmentMswWorkerPlugin: Plugin = {
  name: "development-msw-worker-script",
  apply: "serve",
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      const requestPath = new URL(request.url ?? "/", "http://localhost").pathname;
      if (requestPath !== "/mockServiceWorker.js") return next();
      void readFile(mswWorkerPath)
        .then((source) => {
          response.statusCode = 200;
          response.setHeader("Content-Type", "application/javascript; charset=utf-8");
          response.setHeader("Service-Worker-Allowed", "/");
          response.setHeader("Cache-Control", "no-store");
          response.end(source);
        })
        .catch(() => {
          response.statusCode = 404;
          response.end("MSW service worker is unavailable.");
        });
    });
  },
};

const productionMswExclusionPlugin: Plugin = {
  name: "production-msw-exclusion-guard",
  apply: (config, environment) => environment.command === "build" && config.mode !== "development",
  generateBundle(_options, bundle) {
    const moduleIds = Object.values(bundle).flatMap((output) =>
      output.type === "chunk" ? Object.keys(output.modules) : [],
    );
    const includedModules = findProductionMswModules(moduleIds);
    if (includedModules.length) {
      this.error(
        `Production output includes development-only MSW modules: ${includedModules.join(", ")}`,
      );
    }
  },
};

export default defineConfig({
  vite: {
    plugins: [developmentMswWorkerPlugin, productionMswExclusionPlugin],
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
