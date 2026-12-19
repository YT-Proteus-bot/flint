import { NextRequest, NextResponse } from "next/server";
import { newMessage, updateProject } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  let snapshotId = "";
  try {
    const body = (await req.json()) as { snapshotId?: unknown };
    if (typeof body.snapshotId === "string") snapshotId = body.snapshotId;
  } catch {
    // ignore
  }
  if (!snapshotId) return NextResponse.json({ error: "缺少 snapshotId" }, { status: 400 });

  try {
    const project = await updateProject(id, (p) => {
      const snapshot = p.snapshots.find((s) => s.id === snapshotId);
      if (!snapshot) throw new Error("SNAPSHOT_NOT_FOUND");
      p.currentSnapshotId = snapshot.id;
      p.messages.push(
        newMessage("assistant", `已回滚到版本「${snapshot.label.slice(0, 40)}」`),
      );
    });
    if (!project) return NextResponse.json({ error: "项目不存在" }, { status: 404 });
    return NextResponse.json({ project });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "SNAPSHOT_NOT_FOUND") {
      return NextResponse.json({ error: "版本不存在" }, { status: 404 });
    }
    throw err;
  }
}
