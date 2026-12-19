import { NextRequest, NextResponse } from "next/server";
import {
  clearModelSettings,
  getModelStatus,
  readSavedSettings,
  saveModelSettings,
} from "@/lib/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await getModelStatus());
}

export async function POST(req: NextRequest) {
  let body: { apiKey?: unknown; baseUrl?: unknown; model?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }

  const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
  const baseUrl = typeof body.baseUrl === "string" ? body.baseUrl.trim() : "";
  const model = typeof body.model === "string" ? body.model.trim() : "";

  if (apiKey.length > 512) {
    return NextResponse.json({ error: "API Key 过长" }, { status: 400 });
  }
  if (model.length > 120) {
    return NextResponse.json({ error: "模型名称过长" }, { status: 400 });
  }
  if (baseUrl) {
    try {
      const parsed = new URL(baseUrl);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("bad protocol");
    } catch {
      return NextResponse.json(
        { error: "API Base URL 格式不正确，应以 http(s):// 开头" },
        { status: 400 },
      );
    }
  }

  const saved = await readSavedSettings();
  if (!apiKey && !saved.apiKey?.trim()) {
    return NextResponse.json({ error: "请填写 API Key" }, { status: 400 });
  }

  await saveModelSettings({
    apiKey: apiKey || undefined,
    baseUrl: baseUrl || undefined,
    model: model || undefined,
  });
  return NextResponse.json(await getModelStatus());
}

export async function DELETE() {
  await clearModelSettings();
  return NextResponse.json(await getModelStatus());
}
