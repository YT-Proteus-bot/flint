import { NextRequest, NextResponse } from "next/server";
import { generateApp } from "@/lib/llm";
import { createProject, getProject, newMessage, newSnapshot, updateProject } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

interface GenerateBody {
  prompt?: unknown;
  projectId?: unknown;
}

export async function POST(req: NextRequest) {
  let body: GenerateBody;
  try {
    body = (await req.json()) as GenerateBody;
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt) return NextResponse.json({ error: "请先描述你想要的应用" }, { status: 400 });
  if (prompt.length > 4000) {
    return NextResponse.json({ error: "描述太长了，请精简到 4000 字以内" }, { status: 400 });
  }

  const projectId = typeof body.projectId === "string" ? body.projectId : null;
  const existing = projectId ? await getProject(projectId) : null;
  const current = existing
    ? (existing.snapshots.find((s) => s.id === existing.currentSnapshotId) ?? null)
    : null;

  let result;
  try {
    result = await generateApp({ prompt, current });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "生成失败，请重试";
    return NextResponse.json({ error: message }, { status: 502 });
  }

  const { output, mode } = result;

  // 先调用模型、成功后才落库：失败不会留下空项目或孤立的用户消息
  let savedProject;
  if (existing) {
    savedProject = await updateProject(existing.id, (project) => {
      project.messages.push(newMessage("user", prompt));
      project.messages.push(newMessage("assistant", output.summary));
      const snapshot = newSnapshot(output, prompt);
      project.snapshots.push(snapshot);
      project.currentSnapshotId = snapshot.id;
      // 用户要求改名 / 模型给出新的应用名时，让项目标题同步更新
      if (output.title && output.title !== "未命名应用") project.title = output.title;
    });
  } else {
    const created = await createProject(output.title);
    savedProject = await updateProject(created.id, (project) => {
      project.title = output.title;
      project.messages.push(newMessage("user", prompt));
      project.messages.push(newMessage("assistant", output.summary));
      const snapshot = newSnapshot(output, prompt);
      project.snapshots.push(snapshot);
      project.currentSnapshotId = snapshot.id;
    });
  }

  if (!savedProject) return NextResponse.json({ error: "项目不存在" }, { status: 404 });
  return NextResponse.json({ project: savedProject, mode });
}
