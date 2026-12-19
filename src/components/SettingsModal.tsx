"use client";

import { useEffect, useState } from "react";
import { CheckIcon, CloseIcon } from "./icons";
import type { GenerateMode } from "@/lib/llm";

interface ModelStatus {
  configured: boolean;
  source: "ui" | "env" | "none";
  hasKey: boolean;
  maskedKey: string | null;
  baseUrl: string;
  model: string;
}

const PRESETS: Array<{ name: string; baseUrl: string; model: string }> = [
  { name: "OpenAI", baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
  { name: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat" },
  { name: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", model: "openai/gpt-4o-mini" },
  { name: "硅基流动", baseUrl: "https://api.siliconflow.cn/v1", model: "deepseek-ai/DeepSeek-V3" },
  { name: "阿里百炼", baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1", model: "qwen-plus" },
];

export default function SettingsModal({
  open,
  onClose,
  onModeChange,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  onModeChange: (mode: GenerateMode) => void;
  onToast: (text: string) => void;
}) {
  const [status, setStatus] = useState<ModelStatus | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setError(null);
    setApiKey("");
    (async () => {
      try {
        const res = await fetch("/api/settings", { cache: "no-store" });
        const data = (await res.json()) as ModelStatus;
        if (cancelled) return;
        setStatus(data);
        setBaseUrl(data.baseUrl || "");
        setModel(data.model || "");
      } catch {
        if (!cancelled) setError("读取设置失败，请重试");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const savedKey = status?.source === "ui";
  const canSubmit = !busy && (apiKey.trim().length > 0 || savedKey);

  async function submit(method: "POST" | "DELETE") {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/settings", {
        method,
        headers: method === "POST" ? { "Content-Type": "application/json" } : undefined,
        body: method === "POST" ? JSON.stringify({ apiKey, baseUrl, model }) : undefined,
      });
      const data = (await res.json()) as ModelStatus & { error?: string };
      if (!res.ok) throw new Error(data.error || `请求失败（${res.status}）`);
      setStatus(data);
      setApiKey("");
      onModeChange(data.configured ? "live" : "demo");
      onToast(
        method === "DELETE"
          ? "已清除网页配置"
          : data.configured
            ? "已保存并启用真实模型"
            : "已保存",
      );
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "操作失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="settings-backdrop" onClick={onClose}>
      <div
        className="settings-modal"
        role="dialog"
        aria-modal="true"
        aria-label="模型设置"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="settings-head">
          <div>
            <p className="eyebrow">MODEL SETTINGS</p>
            <h2>模型设置</h2>
          </div>
          <button type="button" className="tool-btn" onClick={onClose} aria-label="关闭模型设置">
            <CloseIcon width={16} height={16} />
          </button>
        </header>

        <div className="settings-body">
          <div className={`settings-banner ${status?.configured ? "ok" : ""}`}>
            {status?.configured ? (
              <>
                <CheckIcon width={14} height={14} />
                <span>
                  当前已连接：{status.source === "env" ? "服务器环境变量" : "网页保存的配置"}（
                  {status.model}）
                </span>
              </>
            ) : (
              <span>当前为演示模式，填入 API Key 后即可使用真实模型生成。</span>
            )}
          </div>

          <div className="settings-field">
            <span className="settings-label">服务商（点一下自动填充地址与模型）</span>
            <div className="settings-presets">
              {PRESETS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  className="preset-chip"
                  onClick={() => {
                    setBaseUrl(p.baseUrl);
                    setModel(p.model);
                  }}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          <label className="settings-field">
            <span className="settings-label">API Key</span>
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={
                status?.hasKey ? `已保存 ${status.maskedKey}，留空保持不变` : "sk-…"
              }
            />
          </label>

          <div className="settings-grid">
            <label className="settings-field">
              <span className="settings-label">API Base URL</span>
              <input
                type="url"
                spellCheck={false}
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://api.openai.com/v1"
              />
            </label>
            <label className="settings-field">
              <span className="settings-label">模型名称</span>
              <input
                type="text"
                spellCheck={false}
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="gpt-4o-mini"
              />
            </label>
          </div>

          <p className="settings-note">
            Key 只保存在本机服务端的数据文件中（data/settings.json，已忽略不入库），不会在页面回显完整内容。保存后立即生效，无需重启服务。
          </p>

          {error && <p className="settings-error">{error}</p>}
        </div>

        <footer className="settings-foot">
          <button
            type="button"
            className="btn-ghost"
            onClick={() => void submit("DELETE")}
            disabled={busy || status?.source !== "ui"}
          >
            清除网页配置
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={() => void submit("POST")}
            disabled={!canSubmit}
          >
            {busy ? "保存中…" : "保存并启用"}
          </button>
        </footer>
      </div>
    </div>
  );
}
