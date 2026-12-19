import { NextRequest, NextResponse } from "next/server";
import { createProject, listProjects } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const projects = await listProjects();
  return NextResponse.json({ projects });
}

export async function POST(req: NextRequest) {
  let title = "未命名应用";
  try {
    const body = (await req.json()) as { title?: unknown };
    if (typeof body.title === "string" && body.title.trim()) {
      title = body.title.trim().slice(0, 40);
    }
  } catch {
    // 空 body 也允许
  }
  const project = await createProject(title);
  return NextResponse.json({ project }, { status: 201 });
}
