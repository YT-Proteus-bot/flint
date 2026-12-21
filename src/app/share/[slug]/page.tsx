import { notFound } from "next/navigation";
import SharedPreview from "@/components/SharedPreview";
import { getProjectBySlug } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function SharePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();

  const current =
    project.snapshots.find((s) => s.id === project.currentSnapshotId) ??
    project.snapshots[project.snapshots.length - 1];
  if (!current) notFound();

  return <SharedPreview title={project.title} snapshot={current} />;
}
