"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpIcon, SparkIcon } from "./icons";
import type { GenerateMode } from "@/lib/llm";
import type { Project } from "@/lib/types";

function messageTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
}

export default function ChatPanel({
  project,
  generating,
  mode,
  onSend,
  onOpenSettings,
}: {
  project: Project;
  generating: boolean;
  mode: GenerateMode;
  onSend: (prompt: string) => Promise<boolean>;
  onOpenSettings: () => void;
}) {
  const [value, setValue] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [project.messages.length, generating]);

  const submit = async () => {
    const text = value.trim();
    if (!text || generating) return;
    const ok = await onSend(text);
    if (ok) setValue("");
  };

  return (
    <>
      <header className="chat-head">
        <div>
          <p className="eyebrow">FLINT · WORKBENCH</p>
          <h1 className="chat-title">和 Flint 一起打磨</h1>
        </div>
        <span className="pill">{project.snapshots.length} 个版本</span>
      </header>

      {mode === "demo" && (
        <div className="demo-banner" role="status">
          <span>演示模式：当前使用内置 React 模板，未调用模型。填入有效 Key 后启用真实 AI 生成。</span>
          <button type="button" onClick={onOpenSettings}>
            配置 Key
          </button>
        </div>
      )}

      <div className="messages" ref={scrollRef}>
        {project.messages.length === 0 && (
          <div className="chat-empty">
            <SparkIcon width={20} height={20} />
            <p>描述你想要的改动，Flint 会在当前版本上继续打磨。</p>
          </div>
        )}

        {project.messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="msg user">
              <div className="bubble">{m.content}</div>
              <span className="msg-time">{messageTime(m.createdAt)}</span>
            </div>
          ) : (
            <div key={m.id} className="msg assistant">
              <span className="avatar">
                <SparkIcon width={13} height={13} />
              </span>
              <div className="assistant-body">
                <p>{m.content}</p>
                <span className="msg-time">{messageTime(m.createdAt)}</span>
              </div>
            </div>
          ),
        )}

        {generating && (
          <div className="msg assistant pending">
            <span className="avatar spinning">
              <SparkIcon width={13} height={13} />
            </span>
            <div className="assistant-body">
              <p className="typing">正在思考并编写页面…</p>
            </div>
          </div>
        )}
      </div>

      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="composer-box">
          <textarea
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void submit();
              }
            }}
            placeholder="继续描述你想改的地方，例如：把主色改成蓝色，并加一个筛选器…"
            rows={2}
            disabled={generating}
            aria-label="修改需求"
          />
          <div className="composer-row">
            <span className="composer-hint">
              {mode === "demo" ? "演示模式 · 配置有效 Key 后支持任意修改" : "Enter 发送 · Shift + Enter 换行"}
            </span>
            <button
              type="submit"
              className="send-btn"
              disabled={!value.trim() || generating}
              aria-label="发送修改需求"
            >
              <ArrowUpIcon width={16} height={16} />
            </button>
          </div>
        </div>
      </form>
    </>
  );
}
