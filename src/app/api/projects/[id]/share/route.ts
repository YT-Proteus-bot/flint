import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { updateProject } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** 生成（或复用）只读分享标识；DELETE 关闭分享。 */
export async function POST(_req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  const project = await updateProject(id, (p) => {
    if (!p.shareSlug) p.shareSlug = randomBytes(6).toString("base64url");
  });
  if (!project) return NextResponse.json({ error: "项目不存在" }, { status: 404 });
  return NextResponse.json({ shareSlug: project.shareSlug });
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  const project = await updateProject(id, (p) => {
    p.shareSlug = null;
  });
  if (!project) return NextResponse.json({ error: "项目不存在" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
