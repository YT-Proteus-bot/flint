"use client";

import { PlusIcon, SettingsIcon, SparkIcon, TrashIcon } from "./icons";
import type { GenerateMode } from "@/lib/llm";
import type { ProjectSummary } from "@/lib/types";

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "刚刚";
  if (min < 60) return `${min} 分钟前`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} 天前`;
  return new Date(iso).toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" });
}

export default function Sidebar({
  projects,
  activeId,
  mode,
  open,
  onClose,
  onNew,
  onSelect,
  onDelete,
  onOpenSettings,
}: {
  projects: ProjectSummary[];
  activeId: string | null;
  mode: GenerateMode;
  open: boolean;
  onClose: () => void;
  onNew: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenSettings: () => void;
}) {
  return (
    <>
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <div className="brand">
          <div className="brand-mark">
            <SparkIcon width={17} height={17} />
          </div>
          <div>
            <div className="brand-name">Flint</div>
            <div className="brand-sub">AI APP STUDIO</div>
          </div>
        </div>

        <button type="button" className="new-btn" onClick={onNew}>
          <PlusIcon width={15} height={15} />
          新建应用
        </button>

        <div className="sidebar-label">
          我的应用{projects.length > 0 ? ` · ${projects.length}` : ""}
        </div>

        <div className="project-list">
          {projects.length === 0 ? (
            <p className="empty-projects">
              还没有应用。
              <br />
              在右侧描述一个想法，Flint 会把它变成可用的网页应用。
            </p>
          ) : (
            projects.map((p) => (
              <div
                key={p.id}
                role="button"
                tabIndex={0}
                className={`project-item ${p.id === activeId ? "active" : ""}`}
                onClick={() => onSelect(p.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect(p.id);
                  }
                }}
              >
                <span className="project-name">{p.title}</span>
                <span className="project-time">{relativeTime(p.updatedAt)}</span>
                <button
                  type="button"
                  className="project-del"
                  aria-label={`删除 ${p.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(p.id);
                  }}
                >
                  <TrashIcon width={13} height={13} />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="sidebar-foot">
          <button
            type="button"
            className="mode-badge mode-btn"
            onClick={onOpenSettings}
            title="配置模型 API"
          >
            <span className={`mode-dot ${mode === "live" ? "live" : ""}`} />
            <span>{mode === "live" ? "已连接模型" : "演示模式 · 点击配置 API"}</span>
            <SettingsIcon width={13} height={13} />
          </button>
          <div className="sidebar-version">Flint v0.1 · ROOT 全栈笔试</div>
        </div>
      </aside>
      {open && <div className="sidebar-backdrop" onClick={onClose} />}
    </>
  );
}
