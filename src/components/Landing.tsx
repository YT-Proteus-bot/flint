"use client";

import { useRef, useState } from "react";
import GeneratingOverlay from "./GeneratingOverlay";
import { ArrowUpIcon, SparkIcon } from "./icons";
import type { GenerateMode } from "@/lib/llm";

const EXAMPLES = [
  {
    emoji: "✅",
    label: "待办清单",
    prompt:
      "做一个极简待办清单，支持添加、勾选完成、按状态筛选和清除已完成，数据保存在本地",
  },
  {
    emoji: "💰",
    label: "记账本",
    prompt: "做一个个人记账本，记录每笔收支，自动统计总收入、总支出和结余",
  },
  {
    emoji: "🗳️",
    label: "投票工具",
    prompt: "做一个团队投票小工具，点击选项投票，实时显示票数和占比，可以添加选项",
  },
  {
    emoji: "🍅",
    label: "番茄钟",
    prompt: "做一个番茄钟，25 分钟专注 + 5 分钟休息，统计今天完成了几个番茄",
  },
];

const FEATURES = [
  { title: "实时预览", text: "生成完立刻可用" },
  { title: "对话迭代", text: "一句话继续修改" },
  { title: "版本回溯", text: "每个版本都能找回" },
  { title: "数据持久化", text: "应用数据存本地" },
];

export default function Landing({
  mode,
  generating,
  onGenerate,
  onOpenSettings,
}: {
  mode: GenerateMode;
  generating: boolean;
  onGenerate: (prompt: string) => Promise<boolean>;
  onOpenSettings: () => void;
}) {
  const [prompt, setPrompt] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const submit = async () => {
    const text = prompt.trim();
    if (!text || generating) return;
    const ok = await onGenerate(text);
    if (ok) setPrompt("");
  };

  return (
    <div className="landing">
      <div className="landing-glow" aria-hidden="true" />

      <div className="hero">
        <span className="hero-pill">
          <SparkIcon width={12} height={12} />
          AI NATIVE APP STUDIO
        </span>
        <h1>
          一句话，敲出你的
          <br />
          <em>下一个应用。</em>
        </h1>
        <p className="hero-sub">
          描述你想要的工具，Flint 把它变成可交互、可下载源码的多文件 React 工程。
          不满意就继续说，直到它长成你想要的样子。
        </p>
      </div>

      <div className="prompt-card">
        <textarea
          ref={textareaRef}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void submit();
            }
          }}
          placeholder="比如：做一个记录每天喝水的打卡应用，有目标进度和连续打卡天数…"
          rows={3}
          disabled={generating}
          aria-label="描述你想要的应用"
        />
        <div className="prompt-row">
          <span className="prompt-hint">Enter 生成 · Shift + Enter 换行</span>
          <button
            type="button"
            className="btn-primary"
            onClick={() => void submit()}
            disabled={!prompt.trim() || generating}
          >
            {generating ? "正在生成…" : "生成应用"}
            <ArrowUpIcon width={15} height={15} />
          </button>
        </div>
      </div>

      <div className="examples">
        <span className="examples-label">或者试试</span>
        {EXAMPLES.map((ex) => (
          <button
            key={ex.label}
            type="button"
            className="chip"
            disabled={generating}
            onClick={() => {
              setPrompt(ex.prompt);
              textareaRef.current?.focus();
            }}
          >
            <span aria-hidden="true">{ex.emoji}</span>
            {ex.label}
          </button>
        ))}
      </div>

      <ul className="feat-row">
        {FEATURES.map((f) => (
          <li key={f.title}>
            <strong>{f.title}</strong>
            <span>{f.text}</span>
          </li>
        ))}
      </ul>

      {mode === "demo" && (
        <p className="demo-note">
          当前为内置演示模式（未配置模型）·{" "}
          <button type="button" className="link-btn" onClick={onOpenSettings}>
            配置 API Key 启用真实生成
          </button>
        </p>
      )}

      {generating && <GeneratingOverlay />}
    </div>
  );
}
