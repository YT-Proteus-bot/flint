import { demoGenerate } from "./templates";
import type { GenerateOutput } from "./types";

const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_MODEL = "gpt-4o-mini";
const REQUEST_TIMEOUT_MS = 110_000;

export type GenerateMode = "live" | "demo";

export function llmConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim());
}

const SYSTEM_PROMPT = `你是 Flint 的应用生成引擎。用户用自然语言描述一个网页应用，你把它变成一个可以立刻运行的单文件 HTML 应用。

输出要求（必须严格遵守）：
- 只输出一个 JSON 对象，不要 markdown 代码围栏，不要任何额外解释文字。
- JSON 结构固定为：{"title": "不超过 12 个字的简洁应用名", "summary": "一句面向用户的中文说明，说清楚这次做了什么", "html": "完整的 HTML 文档字符串"}
- html 必须是完整可运行的 HTML 文档：以 <!DOCTYPE html> 开头，包含 <html>、<head>、<style>、<body>、<script>。
- 所有 CSS 和 JavaScript 都内联在这一个文件里。不引用任何外部资源：不要 CDN，不要外链字体、图片、图标库。图标用内联 SVG 或 emoji。
- 界面默认使用中文。视觉要精致现代：协调的配色、足够的留白、圆角、悬停/按下反馈、基本的移动端适配。避免简陋的原生控件堆砌。
- 真实可用：页面上每个按钮和输入都要有实际行为，不要占位内容，不要 TODO，不要注释掉的功能。
- 需要保存的数据用 localStorage 持久化，并在首次加载时给一份贴近真实使用的示例数据。
- 如果用户消息里提供了「当前应用 HTML」，在它基础上做最小必要修改，保留没有被要求改动的功能、文案和视觉风格。`;

export interface GenerateInput {
  prompt: string;
  currentHtml: string | null;
}

export interface GenerateResult {
  output: GenerateOutput;
  mode: GenerateMode;
}

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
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

function validateOutput(value: unknown): GenerateOutput {
  if (!value || typeof value !== "object") throw new Error("返回内容不是对象");
  const obj = value as Record<string, unknown>;
  const html = typeof obj.html === "string" ? obj.html.trim() : "";
  if (!/<html[\s>]/i.test(html) && !/<!doctype\s+html/i.test(html)) {
    throw new Error("返回的 HTML 文档不完整");
  }
  const title =
    typeof obj.title === "string" && obj.title.trim()
      ? obj.title.trim().slice(0, 24)
      : "未命名应用";
  const summary =
    typeof obj.summary === "string" && obj.summary.trim()
      ? obj.summary.trim().slice(0, 200)
      : "已生成应用";
  return { title, summary, html };
}

async function requestCompletion(messages: ChatMessage[]): Promise<string> {
  const baseUrl = (process.env.OPENAI_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, "");
  const model = process.env.OPENAI_MODEL || DEFAULT_MODEL;
  const apiKey = (process.env.OPENAI_API_KEY || "").trim();

  async function call(useJsonMode: boolean): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const payload: Record<string, unknown> = {
        model,
        messages,
        temperature: 0.4,
      };
      if (useJsonMode) payload.response_format = { type: "json_object" };
      return await fetch(`${baseUrl}/chat/completions`, {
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
  }

  let response: Response;
  try {
    response = await call(true);
    // 部分 OpenAI 兼容网关不认 response_format，退回普通模式再试一次
    if (response.status === 400) response = await call(false);
  } catch (err: unknown) {
    const name = (err as { name?: string })?.name;
    if (name === "AbortError") throw new Error("模型响应超时，请重试一次");
    throw new Error("无法连接模型接口，请检查网络或 OPENAI_BASE_URL");
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    if (response.status === 401 || response.status === 403) {
      throw new Error("模型接口鉴权失败，请检查 OPENAI_API_KEY");
    }
    if (response.status === 429) {
      throw new Error("模型接口限流或额度不足，请稍后再试");
    }
    throw new Error(`模型接口返回错误（${response.status}）：${detail.slice(0, 160)}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string | Array<{ type?: string; text?: string }> } }>;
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

export async function generateApp({ prompt, currentHtml }: GenerateInput): Promise<GenerateResult> {
  if (!llmConfigured()) {
    return { output: demoGenerate({ prompt, currentHtml }), mode: "demo" };
  }

  const userContent = currentHtml
    ? `当前应用 HTML：\n${currentHtml}\n\n用户的修改需求：${prompt}`
    : `用户的应用需求：${prompt}`;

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
              content: `上一次输出不满足要求：${lastError.message}。请重新输出，只返回一个合法 JSON 对象。`,
            },
          ];
    try {
      const raw = await requestCompletion(messages);
      const output = validateOutput(extractJson(raw));
      return { output, mode: "live" };
    } catch (err: unknown) {
      lastError = err instanceof Error ? err : new Error(String(err));
      // 接口级错误（鉴权、限流、网络）重试没有意义，直接抛出
      if (!/JSON|对象|HTML 文档不完整|空内容/.test(lastError.message)) throw lastError;
    }
  }
  throw new Error(`模型输出解析失败（${lastError.message}），请再试一次`);
}
