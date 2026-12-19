import Workbench from "@/components/Workbench";
import { llmConfigured } from "@/lib/llm";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ p?: string | string[] }>;
}) {
  const params = await searchParams;
  const initialProjectId = typeof params.p === "string" ? params.p : null;
  const initialMode = llmConfigured() ? "live" : "demo";
  return <Workbench initialProjectId={initialProjectId} initialMode={initialMode} />;
}
