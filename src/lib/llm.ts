import { resolveModelConfig, type ModelConfig } from "./settings";
import { demoGenerate } from "./templates";
import type { GenerateOutput, ProjectFile, Snapshot } from "./types";

const REQUEST_TIMEOUT_MS = 110_000;

export type GenerateMode = "live" | "demo";

const SYSTEM_PROMPT = `你是 Flint 的应用生成引擎，把用户的自然语言需求变成一个完整、可运行的多文件 React 工程。

输出要求（必须严格遵守）：
- 只输出一个 JSON 对象，不要 markdown 代码围栏，不要任何额外解释文字。
- JSON 结构固定为：
  {"title": "不超过 20 个字的简洁应用名", "summary": "一句面向用户的中文说明，说清楚这次做了什么", "kind": "react", "entry": "src/main.jsx", "files": [{"path": "src/main.jsx", "content": "文件源码"}, ...]}
- files 必须是完整的多文件 React 工程，至少包含这些文件：
  - index.html：根 HTML 页面，包含 <div id="root"></div> 与 <script type="module" src="/src/main.jsx"></script>
  - package.json：常规 Vite + React 工程描述（仅作展示，预览时不会执行 npm install）
  - src/main.jsx：入口。使用 React 18 的 createRoot：
    import React from "react";
    import { createRoot } from "react-dom/client";
    import App from "./App";
    import "./styles.css";
    createRoot(document.getElementById("root")).render(<App />);
  - src/App.jsx：主组件，负责组合各个子组件
  - 至少一个 src/components/*.jsx 子组件（如果应用足够复杂，请拆成更多组件与辅助文件）
  - src/styles.css：普通 CSS（不要 Tailwind CDN、不要外部字体或 CDN）

技术约束（工程会在浏览器里用 esbuild 直接打包，必须遵守）：
- 只允许 import "react"、"react-dom"、"react-dom/client"、"react/jsx-runtime" 以及工程内的相对路径文件（./App、../lib/game 等）。
- 禁止引入任何其它第三方 npm 包（例如 react-router、lucide-react、framer-motion、axios、lodash 等）。
- 所有工程内 import 使用相对路径，不要使用 @ 别名；可以省略 .jsx 后缀。
- 可以用 .jsx 或 .tsx/.ts；JSX 必须语法正确、标签闭合、括号匹配、导入与导出的名字一致。
- 不要引用外部图片、字体、视频；图标用内联 SVG 或 emoji，图片用 CSS 渐变或 data URI。
- 每个文件都要写完整，不能出现省略号、占位注释、TODO。

质量要求：
- 界面默认使用中文。视觉要精致现代：协调的配色、足够的留白、圆角、悬停/按下反馈、过渡动画、移动端适配。不要简陋的原生控件堆砌。
- 真实可用：页面上每个按钮和输入都要有实际行为，不要静态展示页、不要空壳。
- 需要保存的数据用 localStorage 持久化，并在首次加载时提供一份贴近真实使用的示例数据。
- 完整实现需求。例如用户要做 2048，就必须有完整可玩的棋盘、方向键/WASD/按钮操作、分数、最高分、新游戏、胜利与失败判断；用户要做待办，就必须支持添加、完成、删除、筛选等。

迭代要求：
- 如果用户消息里提供了「当前工程（JSON）」，在它基础上做最小必要修改，保留没有被要求改动的功能、文案和视觉风格。
- 如果用户要求改名 / 改标题，请同时更新 JSON 的 title 字段、index.html 的 <title> 以及界面中可见的主标题（例如 <h1> 文案），其余功能保持不变。
- 修改后返回更新后的完整 files 数组（所有文件都要带上，不要只返回修改过的文件），并保持 kind 为 "react"。`;

export interface GenerateInput {
  prompt: string;
  /** 当前版本快照；首版生成为 null，迭代时为当前正在预览的快照 */
  current: Snapshot | null;
}

export interface GenerateResult {
  output: GenerateOutput;
  mode: GenerateMode;
}

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

function maxTokens(): number {
  const raw = Number(process.env.OPENAI_MAX_TOKENS || 8192);
  if (!Number.isFinite(raw) || raw <= 0) return 8192;
  return Math.min(Math.floor(raw), 32000);
}

function extractJson(raw: string): unknown {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  const candidates = [cleaned];
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start >= 0 && end > start) candidates.push(cleaned.slice(start, end + 1));

  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch {
      // 尝试下一个候选
    }
  }
  throw new Error("返回内容不是合法 JSON");
}

function cleanCode(value: string): string {
  let out = value.trim();
  const fence = /^```[a-zA-Z0-9_-]*\s*\r?\n([\s\S]*?)\r?\n```$/;
  const match = out.match(fence);
  if (match) out = match[1].trim();
  return out;
}

function normalizeFilePath(raw: string): string {
  const cleaned = raw.trim().replace(/\\/g, "/");
  const parts: string[] = [];
  for (const seg of cleaned.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") return "";
    parts.push(seg);
  }
  return parts.join("/");
}

function validateOutput(value: unknown): GenerateOutput {
  if (!value || typeof value !== "object") throw new Error("返回内容不是对象");
  const obj = value as Record<string, unknown>;
  const title =
    typeof obj.title === "string" && obj.title.trim()
      ? obj.title.trim().slice(0, 24)
      : "未命名应用";
  const summary =
    typeof obj.summary === "string" && obj.summary.trim()
      ? obj.summary.trim().slice(0, 300)
      : "已生成应用";

  // 首选：多文件 React 工程
  if (Array.isArray(obj.files)) {
    const files: ProjectFile[] = [];
    const seen = new Set<string>();
    for (const item of obj.files) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      if (typeof rec.path !== "string" || typeof rec.content !== "string") continue;
      const path = normalizeFilePath(rec.path);
      if (!path || seen.has(path)) continue;
      seen.add(path);
      files.push({ path, content: cleanCode(rec.content) });
    }
    if (files.length === 0) throw new Error("返回的 files 为空");
    let entry = typeof obj.entry === "string" ? normalizeFilePath(obj.entry) : "";
    if (!entry || !files.some((f) => f.path === entry)) {
      const main =
        files.find((f) => /(^|\/)main\.(jsx|tsx|js|ts)$/.test(f.path)) ??
        files.find((f) => /\.(jsx|tsx)$/.test(f.path));
      if (!main) throw new Error("返回的工程缺少可编译的入口文件（如 src/main.jsx）");
      entry = main.path;
    }
    return { title, summary, kind: "react", files, entry };
  }

  // 兼容：模型仍返回单文件 HTML（历史行为 / 少数模型）
  const html = typeof obj.html === "string" ? cleanCode(obj.html) : "";
  if (!/<html[\s>]/i.test(html) && !/<!doctype\s+html/i.test(html)) {
    throw new Error("返回内容既不是多文件 React 工程，也不是完整的 HTML 文档");
  }
  return { title, summary, kind: "html", html };
}

async function requestCompletion(
  messages: ChatMessage[],
  config: ModelConfig,
): Promise<string> {
  const baseUrl = config.baseUrl.replace(/\/+$/, "");
  const model = config.model;
  const apiKey = config.apiKey;

  // 依次尝试：json 模式 + max_tokens → 去掉 response_format → 再去掉 max_tokens
  // 兼容不支持某个参数或输出上限较小的 OpenAI 兼容网关
  const variants = [
    { jsonMode: true, useMaxTokens: true },
    { jsonMode: false, useMaxTokens: true },
    { jsonMode: false, useMaxTokens: false },
  ];

  let lastStatus = 0;
  let lastDetail = "";

  for (const variant of variants) {
    const payload: Record<string, unknown> = {
      model,
      messages,
      temperature: 0.3,
    };
    if (variant.jsonMode) payload.response_format = { type: "json_object" };
    if (variant.useMaxTokens) payload.max_tokens = maxTokens();

    let response: Response;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        response = await fetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
          cache: "no-store",
        });
      } finally {
        clearTimeout(timer);
      }
    } catch (err: unknown) {
      const name = (err as { name?: string })?.name;
      if (name === "AbortError") throw new Error("模型响应超时，请重试一次");
      throw new Error("无法连接模型接口，请检查网络或 OPENAI_BASE_URL");
    }

    if (response.ok) {
      const data = (await response.json()) as {
        choices?: Array<{
          message?: { content?: string | Array<{ type?: string; text?: string }> };
        }>;
      };
      const content = data.choices?.[0]?.message?.content;
      if (typeof content === "string") return content;
      if (Array.isArray(content)) {
        return content
          .map((part) => (typeof part?.text === "string" ? part.text : ""))
          .join("");
      }
      throw new Error("模型返回了空内容");
    }

    lastStatus = response.status;
    lastDetail = await response.text().catch(() => "");
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        "模型接口鉴权失败：当前模型的 API Key 无效或已过期，请在页面左下角「模型设置」中更新有效的 Key",
      );
    }
    if (response.status === 429) {
      throw new Error("模型接口限流或额度不足，请稍后再试");
    }
    if (response.status !== 400) {
      throw new Error(`模型接口返回错误（${response.status}）：${lastDetail.slice(0, 200)}`);
    }
    // 400 才尝试下一个参数组合
  }

  throw new Error(`模型接口返回错误（${lastStatus}）：${lastDetail.slice(0, 200)}`);
}

function buildUserContent(prompt: string, current: Snapshot | null): string {
  if (!current) return `用户的应用需求：${prompt}`;
  if ((current.kind ?? "html") === "react" && current.files?.length) {
    const existing = JSON.stringify({
      entry: current.entry ?? "src/main.jsx",
      files: current.files,
    });
    return `当前工程（JSON，包含完整文件和入口）：\n${existing}\n\n用户的修改需求：${prompt}`;
  }
  return `当前应用是历史版本的单文件 HTML：\n${current.html}\n\n用户的修改需求：${prompt}\n请按系统要求输出新的多文件 React 工程。`;
}

export async function generateApp({ prompt, current }: GenerateInput): Promise<GenerateResult> {
  const config = await resolveModelConfig();
  if (!config) {
    return { output: demoGenerate({ prompt, current }), mode: "demo" };
  }

  const userContent = buildUserContent(prompt, current);
  let lastError: Error = new Error("模型输出解析失败");

  for (let attempt = 0; attempt < 2; attempt++) {
    const messages: ChatMessage[] =
      attempt === 0
        ? [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: userContent },
          ]
        : [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: userContent },
            {
              role: "user",
              content: `上一次输出不满足要求：${lastError.message}。请重新输出，只返回一个合法 JSON 对象，并确保 files 中包含完整可编译的多文件 React 工程。`,
            },
          ];
    try {
      const raw = await requestCompletion(messages, config);
      const output = validateOutput(extractJson(raw));
      return { output, mode: "live" };
    } catch (err: unknown) {
      lastError = err instanceof Error ? err : new Error(String(err));
      // 只有模型输出内容的问题才重试；鉴权、限流、网络错误直接抛出
      if (!/返回|JSON|空内容/.test(lastError.message)) throw lastError;
    }
  }
  throw new Error(`模型输出解析失败（${lastError.message}），请再试一次`);
}
