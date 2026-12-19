import { notFound } from "next/navigation";
import { getProjectBySlug } from "@/lib/store";

export const dynamic = "force-dynamic";

const FALLBACK_HTML =
  "<!DOCTYPE html><html lang='zh-CN'><body style='font-family:system-ui;display:grid;place-items:center;height:100vh;color:#666'>这个应用还没有可展示的版本。</body></html>";

export default async function SharePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();

  const current =
    project.snapshots.find((s) => s.id === project.currentSnapshotId) ??
    project.snapshots[project.snapshots.length - 1];
  const html = current?.html ?? FALLBACK_HTML;

  return (
    <div className="share-root">
      <div className="share-bar">
        <span>
          由 <a href="/">Flint</a> 生成 · {project.title}
        </span>
        <a href="/">用 Flint 也做一个 →</a>
      </div>
      <iframe
        title={project.title}
        srcDoc={html}
        sandbox="allow-scripts allow-forms allow-modals allow-popups allow-same-origin"
        className="share-frame"
      />
    </div>
  );
}
