"use client";

import { usePreview } from "./usePreview";
import type { Snapshot } from "@/lib/types";

export default function SharedPreview({
  title,
  snapshot,
}: {
  title: string;
  snapshot: Snapshot;
}) {
  const preview = usePreview(snapshot);
  const isReact = snapshot.kind === "react";

  return (
    <div className="share-root">
      <div className="share-bar">
        <span>
          由 <a href="/">Flint</a> 生成 · {title}
          {isReact ? ` · 多文件 React（${snapshot.files?.length ?? 0} 文件）` : ""}
        </span>
        <a href="/">用 Flint 也做一个 →</a>
      </div>
      {preview.status === "ready" ? (
        <iframe
          title={title}
          srcDoc={preview.html}
          sandbox="allow-scripts allow-forms allow-modals allow-popups allow-same-origin"
          className="share-frame"
        />
      ) : preview.status === "compiling" ? (
        <div className="share-state">
          <p>正在编译多文件 React 工程…</p>
        </div>
      ) : (
        <div className="share-state">
          <p>预览无法加载：{preview.error ?? "没有可展示的版本"}</p>
        </div>
      )}
    </div>
  );
}
