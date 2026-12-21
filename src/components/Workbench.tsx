"use client";

import { useCallback, useEffect, useState } from "react";
import ChatPanel from "./ChatPanel";
import Landing from "./Landing";
import PreviewPane from "./PreviewPane";
import SettingsModal from "./SettingsModal";
import Sidebar from "./Sidebar";
import { CloseIcon, MenuIcon } from "./icons";
import type { GenerateMode } from "@/lib/llm";
import type { Project, ProjectSummary } from "@/lib/types";

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };
  if (init?.body) headers["Content-Type"] = "application/json";
  const res = await fetch(url, { cache: "no-store", ...init, headers });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // 非 JSON 响应按状态码报错
  }
  if (!res.ok) {
    const message = (data as { error?: string } | null)?.error;
    throw new Error(message || `请求失败（${res.status}）`);
  }
  return data as T;
}

function syncUrl(projectId: string | null) {
  const url = projectId ? `/?p=${encodeURIComponent(projectId)}` : "/";
  window.history.replaceState(null, "", url);
}

export default function Workbench({
  initialProjectId,
  initialMode,
}: {
  initialProjectId: string | null;
  initialMode: GenerateMode;
}) {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [active, setActive] = useState<Project | null>(null);
  const [mode, setMode] = useState<GenerateMode>(initialMode);
  const [generating, setGenerating] = useState(false);
  const [booting, setBooting] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const showToast = useCallback((text: string) => {
    setToast({ id: Date.now(), text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(timer);
  }, [toast]);

  const refreshProjects = useCallback(async () => {
    try {
      const res = await api<{ projects: ProjectSummary[] }>("/api/projects");
      setProjects(res.projects);
    } catch {
      // 列表刷新失败不打断当前工作
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [listRes, projectRes] = await Promise.all([
          api<{ projects: ProjectSummary[] }>("/api/projects"),
          initialProjectId
            ? api<{ project: Project }>(`/api/projects/${encodeURIComponent(initialProjectId)}`).catch(
                () => null,
              )
            : Promise.resolve(null),
        ]);
        if (cancelled) return;
        setProjects(listRes.projects);
        if (projectRes) setActive(projectRes.project);
      } catch (err: unknown) {
        if (!cancelled) setError(err instanceof Error ? err.message : "加载失败，请刷新重试");
      } finally {
        if (!cancelled) setBooting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialProjectId]);

  const handleGenerate = useCallback(
    async (prompt: string): Promise<boolean> => {
      if (generating) return false;
      setError(null);
      setGenerating(true);
      try {
        const body: { prompt: string; projectId?: string } = { prompt };
        if (active) body.projectId = active.id;
        const res = await api<{ project: Project; mode: GenerateMode }>("/api/generate", {
          method: "POST",
          body: JSON.stringify(body),
        });
        setActive(res.project);
        setMode(res.mode);
        syncUrl(res.project.id);
        void refreshProjects();
        return true;
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "生成失败，请重试");
        return false;
      } finally {
        setGenerating(false);
      }
    },
    [active, generating, refreshProjects],
  );

  const handleSelectProject = useCallback(
    async (id: string) => {
      setMobileSidebar(false);
      if (generating) {
        showToast("正在生成中，等待当前任务完成");
        return;
      }
      if (active?.id === id) return;
      try {
        const res = await api<{ project: Project }>(`/api/projects/${encodeURIComponent(id)}`);
        setActive(res.project);
        setError(null);
        syncUrl(id);
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : "打开项目失败");
        void refreshProjects();
      }
    },
    [active?.id, generating, refreshProjects, showToast],
  );

  const handleNewProject = useCallback(() => {
    setMobileSidebar(false);
    if (generating) {
      showToast("正在生成中，等待当前任务完成");
      return;
    }
    setActive(null);
    setError(null);
    syncUrl(null);
  }, [generating, showToast]);

  const handleDeleteProject = useCallback(
    async (id: string) => {
      if (generating) {
        showToast("正在生成中，等待当前任务完成");
        return;
      }
      if (!window.confirm("删除后不可恢复，确定删除这个应用吗？")) return;
      try {
        await api<{ ok: boolean }>(`/api/projects/${encodeURIComponent(id)}`, { method: "DELETE" });
        if (active?.id === id) {
          setActive(null);
          syncUrl(null);
        }
        await refreshProjects();
        showToast("已删除");
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : "删除失败");
      }
    },
    [active?.id, generating, refreshProjects, showToast],
  );

  const handleRestore = useCallback(
    async (snapshotId: string) => {
      if (!active || generating) return;
      try {
        const res = await api<{ project: Project }>(
          `/api/projects/${encodeURIComponent(active.id)}/restore`,
          { method: "POST", body: JSON.stringify({ snapshotId }) },
        );
        setActive(res.project);
        void refreshProjects();
        showToast("已恢复到所选版本");
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : "恢复失败");
      }
    },
    [active, generating, refreshProjects, showToast],
  );

  const handleShare = useCallback(async (): Promise<string | null> => {
    if (!active) return null;
    try {
      const res = await api<{ shareSlug: string }>(
        `/api/projects/${encodeURIComponent(active.id)}/share`,
        { method: "POST" },
      );
      const url = `${window.location.origin}/share/${res.shareSlug}`;
      try {
        await navigator.clipboard.writeText(url);
        showToast("分享链接已复制到剪贴板");
      } catch {
        showToast("分享链接已生成，请手动复制地址栏中的链接");
      }
      return url;
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "生成分享链接失败");
      return null;
    }
  }, [active, showToast]);

  return (
    <div className="app-shell">
      <Sidebar
        projects={projects}
        activeId={active?.id ?? null}
        mode={mode}
        open={mobileSidebar}
        onClose={() => setMobileSidebar(false)}
        onNew={handleNewProject}
        onSelect={handleSelectProject}
        onDelete={handleDeleteProject}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="main">
        {booting ? (
          <div className="splash">
            <div className="splash-mark">
              <span />
            </div>
            <p>Flint 正在准备工作台…</p>
          </div>
        ) : active ? (
          <div className="workbench">
            <section className="chat-pane">
              <ChatPanel
                project={active}
                generating={generating}
                mode={mode}
                onSend={handleGenerate}
                onOpenSettings={() => setSettingsOpen(true)}
              />
            </section>
            <section className="preview-pane">
              <PreviewPane
                project={active}
                generating={generating}
                mode={mode}
                onRestore={handleRestore}
                onShare={handleShare}
              />
            </section>
          </div>
        ) : (
          <Landing
            mode={mode}
            generating={generating}
            onGenerate={handleGenerate}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}

        <button
          type="button"
          className="mobile-menu-btn"
          aria-label="打开项目列表"
          onClick={() => setMobileSidebar(true)}
        >
          <MenuIcon width={18} height={18} />
        </button>
      </main>

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
          <button type="button" aria-label="关闭提示" onClick={() => setError(null)}>
            <CloseIcon width={14} height={14} />
          </button>
        </div>
      )}

      {toast && (
        <div className="toast" key={toast.id}>
          {toast.text}
        </div>
      )}

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onModeChange={setMode}
        onToast={showToast}
      />
    </div>
  );
}
