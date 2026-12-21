"use client";

import { useEffect, useState } from "react";
import GeneratingOverlay from "./GeneratingOverlay";
import { usePreview } from "./usePreview";
import {
  CheckIcon,
  CloseIcon,
  DesktopIcon,
  DownloadIcon,
  FilesIcon,
  HistoryIcon,
  PhoneIcon,
  RefreshIcon,
  ShareIcon,
  SparkIcon,
  TabletIcon,
} from "./icons";
import type { GenerateMode } from "@/lib/llm";
import type { Project } from "@/lib/types";

type Device = "desktop" | "tablet" | "mobile";

const DEVICE_WIDTH: Record<Device, string> = {
  desktop: "100%",
  tablet: "min(768px, 100%)",
  mobile: "min(390px, 100%)",
};

function formatStamp(iso: string): string {
  return new Date(iso).toLocaleString("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function PreviewPane({
  project,
  generating,
  mode,
  onRestore,
  onShare,
}: {
  project: Project;
  generating: boolean;
  mode: GenerateMode;
  onRestore: (snapshotId: string) => Promise<void>;
  onShare: () => Promise<string | null>;
}) {
  const [device, setDevice] = useState<Device>("desktop");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [filesOpen, setFilesOpen] = useState(false);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [frameKey, setFrameKey] = useState(0);
  const [copied, setCopied] = useState(false);

  const current =
    project.snapshots.find((s) => s.id === project.currentSnapshotId) ??
    project.snapshots[project.snapshots.length - 1] ??
    null;
  const currentIndex = current
    ? project.snapshots.findIndex((s) => s.id === current.id) + 1
    : 0;

  const preview = usePreview(current);
  const kind = current?.kind ?? "html";
  const isReact = kind === "react";
  const files = current?.files ?? [];
  const activePath =
    selectedPath && files.some((f) => f.path === selectedPath)
      ? selectedPath
      : (current?.entry ?? files[0]?.path ?? null);
  const activeFile = files.find((f) => f.path === activePath) ?? null;

  useEffect(() => {
    setHistoryOpen(false);
    setFilesOpen(false);
    setSelectedPath(null);
    setCopied(false);
  }, [project.id]);

  useEffect(() => {
    setHistoryOpen(false);
    setFilesOpen(false);
  }, [current?.id]);

  const downloadProject = async () => {
    if (!current) return;
    if (!isReact) {
      triggerDownload(
        new Blob([current.html], { type: "text/html;charset=utf-8" }),
        `${project.title || "app"}.html`,
      );
      return;
    }
    const JSZip = (await import("jszip")).default;
    const zip = new JSZip();
    for (const file of files) zip.file(file.path, file.content);
    const blob = await zip.generateAsync({ type: "blob" });
    triggerDownload(blob, `${project.title || "app"}-react.zip`);
  };

  const shareProject = async () => {
    const url = await onShare();
    if (url) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    }
  };

  const restore = async (snapshotId: string) => {
    await onRestore(snapshotId);
    setHistoryOpen(false);
  };

  return (
    <>
      <header className="preview-head">
        <div className="preview-title-wrap">
          <span className={`title-dot ${mode === "demo" ? "demo" : ""}`} />
          <span className="preview-title">{project.title}</span>
          <span className={`mode-tag ${mode}`}>
            {mode === "demo" ? "演示模式" : "AI 实时生成"}
          </span>
          {isReact && <span className="kind-tag">多文件 React · {files.length} 文件</span>}
        </div>

        <div className="preview-tools">
          <div className="device-group" role="group" aria-label="预览尺寸">
            <button
              type="button"
              className={`device-btn ${device === "desktop" ? "on" : ""}`}
              title="桌面"
              onClick={() => setDevice("desktop")}
            >
              <DesktopIcon width={15} height={15} />
            </button>
            <button
              type="button"
              className={`device-btn ${device === "tablet" ? "on" : ""}`}
              title="平板"
              onClick={() => setDevice("tablet")}
            >
              <TabletIcon width={15} height={15} />
            </button>
            <button
              type="button"
              className={`device-btn ${device === "mobile" ? "on" : ""}`}
              title="手机"
              onClick={() => setDevice("mobile")}
            >
              <PhoneIcon width={15} height={15} />
            </button>
          </div>

          <button
            type="button"
            className="tool-btn"
            title="重新载入预览"
            onClick={() => setFrameKey((k) => k + 1)}
          >
            <RefreshIcon width={15} height={15} />
          </button>

          {isReact && (
            <button
              type="button"
              className={`tool-btn file-tool ${filesOpen ? "active" : ""}`}
              title="查看多文件 React 工程源码"
              onClick={() => {
                setFilesOpen((v) => !v);
                setHistoryOpen(false);
              }}
            >
              <FilesIcon width={15} height={15} />
              <span>{files.length}</span>
            </button>
          )}

          <button
            type="button"
            className={`tool-btn ${historyOpen ? "active" : ""}`}
            title="版本历史"
            onClick={() => {
              setHistoryOpen((v) => !v);
              setFilesOpen(false);
            }}
          >
            <HistoryIcon width={15} height={15} />
          </button>
          <button
            type="button"
            className="tool-btn"
            title={isReact ? "下载 React 工程 (.zip)" : "下载 HTML"}
            onClick={() => void downloadProject()}
          >
            <DownloadIcon width={15} height={15} />
          </button>
          <button type="button" className="tool-btn" title="生成分享链接" onClick={() => void shareProject()}>
            {copied ? (
              <CheckIcon width={15} height={15} style={{ color: "var(--ok)" }} />
            ) : (
              <ShareIcon width={15} height={15} />
            )}
          </button>
        </div>
      </header>

      <div className="preview-stage">
        <div className="frame-wrap" style={{ width: DEVICE_WIDTH[device] }}>
          {preview.status === "ready" ? (
            <iframe
              key={`${current?.id ?? "none"}-${frameKey}`}
              title={`${project.title} 预览`}
              srcDoc={preview.html}
              sandbox="allow-scripts allow-forms allow-modals allow-popups allow-same-origin"
              className="preview-frame"
            />
          ) : preview.status === "compiling" ? (
            <div className="compile-state">
              <div className="compile-card">
                <span className="gen-spark">
                  <SparkIcon width={24} height={24} />
                </span>
                <strong>正在编译多文件 React 工程</strong>
                <p>{files.length} 个文件 · 浏览器内 esbuild 打包中</p>
              </div>
            </div>
          ) : preview.status === "error" ? (
            <div className="compile-state">
              <div className="compile-error-card">
                <strong>React 工程编译失败</strong>
                <p>生成的代码存在语法或导入错误。可以在左侧发送「请修复编译错误，并输出完整工程」让模型重新生成。</p>
                <pre>{preview.error}</pre>
              </div>
            </div>
          ) : (
            <div className="no-preview">还没有可预览的内容</div>
          )}
        </div>

        {generating && <GeneratingOverlay />}

        {historyOpen && (
          <>
            <div className="drawer-backdrop" onClick={() => setHistoryOpen(false)} />
            <aside className="history-drawer">
              <div className="history-head">
                <div>
                  <p className="eyebrow">VERSIONS</p>
                  <h2>版本历史</h2>
                </div>
                <button
                  type="button"
                  className="tool-btn"
                  aria-label="关闭版本历史"
                  onClick={() => setHistoryOpen(false)}
                >
                  <CloseIcon width={15} height={15} />
                </button>
              </div>
              <div className="history-list">
                {project.snapshots
                  .slice()
                  .reverse()
                  .map((s, i) => {
                    const ordinal = project.snapshots.length - i;
                    const isCurrent = s.id === current?.id;
                    return (
                      <div key={s.id} className={`history-item ${isCurrent ? "current" : ""}`}>
                        <div className="history-top">
                          <span className="history-ver">v{ordinal}</span>
                          <span className="history-time">{formatStamp(s.createdAt)}</span>
                        </div>
                        <p className="history-label">{s.label}</p>
                        {isCurrent ? (
                          <span className="history-now">当前版本</span>
                        ) : (
                          <button
                            type="button"
                            className="history-restore"
                            disabled={generating}
                            onClick={() => void restore(s.id)}
                          >
                            恢复到这一版
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>
            </aside>
          </>
        )}

        {filesOpen && current && isReact && (
          <>
            <div className="drawer-backdrop" onClick={() => setFilesOpen(false)} />
            <aside className="history-drawer files-drawer" aria-label="工程文件">
              <div className="history-head">
                <div>
                  <p className="eyebrow">PROJECT FILES</p>
                  <h2>工程文件 · {files.length}</h2>
                  <p className="files-sub">
                    React + Vite 风格多文件工程 · 入口 {current.entry ?? "src/main.jsx"}
                  </p>
                </div>
                <button
                  type="button"
                  className="tool-btn"
                  aria-label="关闭工程文件"
                  onClick={() => setFilesOpen(false)}
                >
                  <CloseIcon width={15} height={15} />
                </button>
              </div>
              <div className="file-tabs">
                {files.map((f) => (
                  <button
                    key={f.path}
                    type="button"
                    className={`file-tab ${activePath === f.path ? "on" : ""}`}
                    onClick={() => setSelectedPath(f.path)}
                  >
                    {f.path}
                  </button>
                ))}
              </div>
              <pre className="code-view">{activeFile?.content ?? ""}</pre>
            </aside>
          </>
        )}
      </div>

      <footer className="preview-foot">
        <span>
          由 Flint 生成
          {current ? ` · v${currentIndex} / ${project.snapshots.length}` : ""}
        </span>
        <span>
          {current
            ? isReact
              ? `${files.length} 个文件 · 多文件 React 工程（源码可查看 / 下载 zip）`
              : `${Math.max(1, Math.round(current.html.length / 1024))} KB · 单文件 HTML`
            : ""}
        </span>
      </footer>
    </>
  );
}
