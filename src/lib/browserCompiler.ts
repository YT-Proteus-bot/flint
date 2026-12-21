import type { Plugin } from "esbuild-wasm";
import type { ProjectFile } from "./types";

/**
 * 浏览器内多文件 React 工程编译器。
 * - esbuild-wasm 打包用户生成的 JSX/TSX 与 CSS；
 * - react / react-dom 解析到内置的 React 18 UMD（public/vendor），
 *   因此生成的工程不需要 npm install，也不依赖任何外部 CDN。
 * 只在浏览器中调用（useEffect / 事件回调里）。
 */

type EsbuildModule = typeof import("esbuild-wasm");

interface EsbuildGlobal {
  __flintEsbuild?: Promise<EsbuildModule>;
}

const g = globalThis as unknown as EsbuildGlobal;

function loadEsbuild(): Promise<EsbuildModule> {
  if (!g.__flintEsbuild) {
    g.__flintEsbuild = import("esbuild-wasm")
      .then(async (raw) => {
        const mod = raw as unknown as { default?: EsbuildModule };
        const esbuild = mod.default ?? (raw as EsbuildModule);
        try {
          await esbuild.initialize({ wasmURL: "/esbuild.wasm" });
        } catch (err: unknown) {
          // 热更新后模块可能重复初始化，已初始化时继续用同一个实例
          if (!/already/i.test(String(err))) throw err;
        }
        return esbuild;
      })
      .catch((err: unknown) => {
        g.__flintEsbuild = undefined;
        throw err;
      });
  }
  return g.__flintEsbuild;
}

const REACT_SHIM = `const React = window.React;
export default React;
export const Children = React.Children;
export const Component = React.Component;
export const Fragment = React.Fragment;
export const PureComponent = React.PureComponent;
export const StrictMode = React.StrictMode;
export const Suspense = React.Suspense;
export const cloneElement = React.cloneElement;
export const createContext = React.createContext;
export const createElement = React.createElement;
export const createRef = React.createRef;
export const forwardRef = React.forwardRef;
export const isValidElement = React.isValidElement;
export const lazy = React.lazy;
export const memo = React.memo;
export const useCallback = React.useCallback;
export const useContext = React.useContext;
export const useDebugValue = React.useDebugValue;
export const useDeferredValue = React.useDeferredValue;
export const useEffect = React.useEffect;
export const useId = React.useId;
export const useImperativeHandle = React.useImperativeHandle;
export const useInsertionEffect = React.useInsertionEffect;
export const useLayoutEffect = React.useLayoutEffect;
export const useMemo = React.useMemo;
export const useReducer = React.useReducer;
export const useRef = React.useRef;
export const useState = React.useState;
export const useSyncExternalStore = React.useSyncExternalStore;
export const useTransition = React.useTransition;
export const startTransition = React.startTransition;
`;

const JSX_RUNTIME_SHIM = `const React = window.React;
export const Fragment = React.Fragment;
function create(type, config, maybeKey) {
  const props = {};
  const children = config.children;
  let key = maybeKey;
  for (const k in config) {
    if (k === "children" || k === "key") continue;
    props[k] = config[k];
  }
  if (key === undefined && config.key !== undefined) key = config.key;
  if (key !== undefined) props.key = "" + key;
  return React.createElement(type, props, children);
}
export const jsx = create;
export const jsxs = create;
export const jsxDEV = create;
`;

const REACT_DOM_CLIENT_SHIM = `const ReactDOM = window.ReactDOM;
export function createRoot(container, options) { return ReactDOM.createRoot(container, options); }
export function hydrateRoot(container, initialChildren, options) { return ReactDOM.hydrateRoot(container, initialChildren, options); }
export default { createRoot, hydrateRoot };
`;

const REACT_DOM_SHIM = `const ReactDOM = window.ReactDOM;
export default ReactDOM;
export const createPortal = ReactDOM.createPortal;
export const flushSync = ReactDOM.flushSync;
`;

const SHIMS: Record<string, string> = {
  react: REACT_SHIM,
  "react/jsx-runtime": JSX_RUNTIME_SHIM,
  "react/jsx-dev-runtime": JSX_RUNTIME_SHIM,
  "react-dom/client": REACT_DOM_CLIENT_SHIM,
  "react-dom": REACT_DOM_SHIM,
};

function normalizeProjectPath(raw: string): string {
  const cleaned = raw.replace(/\\/g, "/").trim();
  const parts: string[] = [];
  for (const seg of cleaned.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") {
      parts.pop();
      continue;
    }
    parts.push(seg);
  }
  return parts.join("/");
}

function stripQuery(spec: string): string {
  const i = spec.indexOf("?");
  return i >= 0 ? spec.slice(0, i) : spec;
}

function resolveRelative(
  importer: string,
  spec: string,
  files: Map<string, string>,
): string | null {
  const baseDir = importer.includes("/")
    ? importer.slice(0, importer.lastIndexOf("/") + 1)
    : "";
  const raw = spec.startsWith("/") ? spec.slice(1) : baseDir + spec;
  const clean = normalizeProjectPath(raw);
  const candidates = [
    clean,
    clean + ".jsx",
    clean + ".js",
    clean + ".tsx",
    clean + ".ts",
    clean + ".css",
    clean + ".json",
    clean + "/index.jsx",
    clean + "/index.js",
    clean + "/index.tsx",
    clean + "/index.ts",
    clean + "/index.css",
  ];
  for (const candidate of candidates) {
    if (files.has(candidate)) return candidate;
  }
  return null;
}

function loaderFor(path: string): "jsx" | "tsx" | "js" | "ts" | "css" | "json" {
  if (path.endsWith(".tsx")) return "tsx";
  if (path.endsWith(".ts")) return "ts";
  if (path.endsWith(".jsx")) return "jsx";
  if (path.endsWith(".json")) return "json";
  if (path.endsWith(".css")) return "css";
  return "jsx"; // 允许把 JSX 写在 .js 里
}

interface EsbuildMessageLike {
  text?: string;
  location?: { file?: string; line?: number; column?: number } | null;
}

function formatBuildError(err: unknown): string {
  const detail = err as { errors?: EsbuildMessageLike[]; message?: string };
  if (Array.isArray(detail?.errors) && detail.errors.length > 0) {
    const lines = detail.errors.slice(0, 6).map((m) => {
      const loc = m.location;
      const where = loc
        ? `${loc.file ?? "工程"}:${loc.line ?? "?"}:${loc.column ?? "?"} `
        : "";
      return `- ${where}${m.text ?? "语法错误"}`;
    });
    return lines.join("\n");
  }
  return detail?.message || (err instanceof Error ? err.message : String(err));
}

function escapeInlineScript(code: string): string {
  return code.replace(/<\/script/gi, "<\\/script");
}

/**
 * 编译多文件 React 工程为可在 iframe srcDoc 中运行的完整 HTML。
 * 失败时抛出带有可读错误信息的 Error（文件:行:列 + 说明）。
 */
export async function compileReactProject(
  files: ProjectFile[],
  entry: string,
): Promise<string> {
  if (typeof window === "undefined") {
    throw new Error("编译只能在浏览器中进行");
  }
  const map = new Map<string, string>();
  for (const f of files) {
    const path = normalizeProjectPath(f.path);
    if (path) map.set(path, f.content);
  }
  const entryPath = normalizeProjectPath(entry || "src/main.jsx");
  if (!map.has(entryPath)) {
    throw new Error(`找不到入口文件 ${entryPath || "(空)"}`);
  }

  const esbuild = await loadEsbuild();

  const virtualPlugin: Plugin = {
    name: "flint-virtual-fs",
    setup(build) {
      build.onResolve({ filter: /.*/ }, (args) => {
        if (args.kind === "entry-point") {
          const p = normalizeProjectPath(args.path);
          if (map.has(p)) return { path: p, namespace: "flint-file" };
          return { errors: [{ text: `找不到入口文件 ${p}` }] };
        }
        const spec = stripQuery(args.path);
        if (spec === "react" || spec === "react-dom" || spec === "react-dom/client") {
          return { path: spec, namespace: "flint-shim" };
        }
        if (spec === "react/jsx-runtime" || spec === "react/jsx-dev-runtime") {
          return { path: spec, namespace: "flint-shim" };
        }
        if (spec.startsWith(".") || spec.startsWith("/")) {
          const resolved = resolveRelative(args.importer, spec, map);
          if (resolved) return { path: resolved, namespace: "flint-file" };
          return {
            errors: [{ text: `无法解析模块 ${spec}（来自 ${args.importer}）` }],
          };
        }
        return {
          errors: [
            {
              text: `不支持的依赖 "${spec}"：只允许 react、react-dom 以及与工程内文件的相对路径导入`,
            },
          ],
        };
      });

      build.onLoad({ filter: /.*/, namespace: "flint-shim" }, (args) => {
        const contents = SHIMS[args.path];
        if (!contents) return { errors: [{ text: `未知的运行时模块 ${args.path}` }] };
        return { contents, loader: "js" };
      });

      build.onLoad({ filter: /.*/, namespace: "flint-file" }, (args) => {
        const contents = map.get(args.path);
        if (contents === undefined) {
          return { errors: [{ text: `找不到文件 ${args.path}` }] };
        }
        return { contents, loader: loaderFor(args.path) };
      });
    },
  };

  let result;
  try {
    result = await esbuild.build({
      entryPoints: [entryPath],
      bundle: true,
      write: false,
      outdir: "flint-build",
      format: "iife",
      platform: "browser",
      target: ["es2018"],
      jsx: "automatic",
      define: { "process.env.NODE_ENV": '"production"' },
      logLevel: "silent",
      plugins: [virtualPlugin],
    });
  } catch (err: unknown) {
    throw new Error(formatBuildError(err));
  }

  const outputs = result.outputFiles ?? [];
  const jsParts: string[] = [];
  const cssParts: string[] = [];
  for (const out of outputs) {
    if (out.path.endsWith(".css")) cssParts.push(out.text);
    else if (out.path.endsWith(".js") || out.path.endsWith(".mjs")) jsParts.push(out.text);
  }
  if (jsParts.length === 0) {
    throw new Error("编译没有产出 JavaScript 文件，请检查入口文件是否为空");
  }

  const origin = window.location.origin;
  const css = cssParts.join("\n");
  const js = jsParts.join("\n");
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>${css}</style>
</head>
<body>
<div id="root"></div>
<script src="${origin}/vendor/react.production.min.js"></script>
<script src="${origin}/vendor/react-dom.production.min.js"></script>
<script>${escapeInlineScript(js)}</script>
</body>
</html>`;
}
