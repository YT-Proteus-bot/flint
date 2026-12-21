"use client";

import { useEffect, useState } from "react";
import { compileReactProject } from "@/lib/browserCompiler";
import type { Snapshot } from "@/lib/types";

export interface PreviewState {
  status: "empty" | "compiling" | "ready" | "error";
  html: string;
  error?: string;
}

const cache = new Map<string, PreviewState>();

function initialState(snapshot: Snapshot | null): PreviewState {
  if (!snapshot) return { status: "empty", html: "" };
  const cached = cache.get(snapshot.id);
  if (cached) return cached;
  if ((snapshot.kind ?? "html") !== "react") {
    return { status: "ready", html: snapshot.html };
  }
  return { status: "compiling", html: "" };
}

/**
 * 把快照变成可放进 iframe srcDoc 的 HTML：
 * - 旧版单文件 HTML 快照直接返回；
 * - 多文件 React 快照在浏览器里用 esbuild-wasm 编译，结果按快照 id 缓存。
 */
export function usePreview(snapshot: Snapshot | null): PreviewState {
  const [state, setState] = useState<PreviewState>(() => initialState(snapshot));

  useEffect(() => {
    let cancelled = false;
    if (!snapshot) {
      setState({ status: "empty", html: "" });
      return;
    }
    const cached = cache.get(snapshot.id);
    if (cached) {
      setState(cached);
      return;
    }
    if ((snapshot.kind ?? "html") !== "react") {
      const ready: PreviewState = { status: "ready", html: snapshot.html };
      cache.set(snapshot.id, ready);
      setState(ready);
      return;
    }

    setState({ status: "compiling", html: "" });
    compileReactProject(snapshot.files ?? [], snapshot.entry || "src/main.jsx")
      .then((html) => {
        const ready: PreviewState = { status: "ready", html };
        cache.set(snapshot.id, ready);
        if (!cancelled) setState(ready);
      })
      .catch((err: unknown) => {
        const failed: PreviewState = {
          status: "error",
          html: "",
          error: err instanceof Error ? err.message : String(err),
        };
        cache.set(snapshot.id, failed);
        if (!cancelled) setState(failed);
      });

    return () => {
      cancelled = true;
    };
  }, [snapshot]);

  return state;
}
