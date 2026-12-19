"use client";

import { useEffect, useState } from "react";
import GeneratingOverlay from "./GeneratingOverlay";
import {
  CheckIcon,
  CloseIcon,
  DesktopIcon,
  DownloadIcon,
  HistoryIcon,
  PhoneIcon,
  RefreshIcon,
  ShareIcon,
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
  const [frameKey, setFrameKey] = useState(0);
  const [copied, setCopied] = useState(false);

  const current =
    project.snapshots.find((s) => s.id === project.currentSnapshotId) ??
    project.snapshots[project.snapshots.length - 1] ??
    null;
  const currentIndex = current
    ? project.snapshots.findIndex((s) => s.id === current.id) + 1
    : 0;

  useEffect(() => {
    setHistoryOpen(false);
    setCopied(false);
  }, [project.id]);

  const downloadHtml = () => {
    if (!current) return;
    const blob = new Blob([current.html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.title || "app"}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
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
          <button
            type="button"
            className={`tool-btn ${historyOpen ? "active" : ""}`}
            title="版本历史"
            onClick={() => setHistoryOpen((v) => !v)}
          >
            <HistoryIcon width={15} height={15} />
          </button>
          <button type="button" className="tool-btn" title="下载 HTML" onClick={downloadHtml}>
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
          {current ? (
            <iframe
              key={`${current.id}-${frameKey}`}
              title={`${project.title} 预览`}
              srcDoc={current.html}
              sandbox="allow-scripts allow-forms allow-modals allow-popups allow-same-origin"
              className="preview-frame"
            />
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
      </div>

      <footer className="preview-foot">
        <span>
          由 Flint 生成
          {current ? ` · v${currentIndex} / ${project.snapshots.length}` : ""}
        </span>
        <span>
          {current ? `${Math.max(1, Math.round(current.html.length / 1024))} KB · 单文件 HTML` : ""}
        </span>
      </footer>
    </>
  );
}
