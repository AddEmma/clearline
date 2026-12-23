import fs from "node:fs";
import module from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PROJECT_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);
const SRC_ROOT = path.join(PROJECT_ROOT, "src");

const STUB_NEXT_HEADERS_URL =
  "data:text/javascript," +
  encodeURIComponent(`
export async function cookies() {
  return {
    get(name) {
      const store = globalThis.__TEST_COOKIES || {};
      const value = store[name];
      return value !== undefined ? { name, value } : undefined;
    },
    set() {},
    delete() {},
  };
}
`);

function resolveWithTsExtension(basePath) {
  if (fs.existsSync(basePath) && fs.statSync(basePath).isFile()) {
    return pathToFileURL(basePath).href;
  }
  const tsPath = `${basePath}.ts`;
  if (fs.existsSync(tsPath)) {
    return pathToFileURL(tsPath).href;
  }
  const tsxPath = `${basePath}.tsx`;
  if (fs.existsSync(tsxPath)) {
    return pathToFileURL(tsxPath).href;
  }
  const indexTsPath = path.join(basePath, "index.ts");
  if (fs.existsSync(indexTsPath)) {
    return pathToFileURL(indexTsPath).href;
  }
  return null;
}

module.registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/headers") {
      return {
        url: STUB_NEXT_HEADERS_URL,
        shortCircuit: true,
      };
    }
    if (specifier === "next/server") {
      return nextResolve("next/server.js", context);
    }
    if (specifier.startsWith("@/")) {
      const resolved = resolveWithTsExtension(
        path.join(SRC_ROOT, specifier.slice(2))
      );
      if (resolved) {
        return { url: resolved, shortCircuit: true };
      }
    }
    if (
      context.parentURL &&
      !context.parentURL.startsWith("data:") &&
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      !path.extname(specifier)
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const resolved = resolveWithTsExtension(path.resolve(parentDir, specifier));
      if (resolved) {
        return { url: resolved, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
});
