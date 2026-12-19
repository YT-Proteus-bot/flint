import Workbench from "@/components/Workbench";
import { resolveModelConfig } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ p?: string | string[] }>;
}) {
  const params = await searchParams;
  const initialProjectId = typeof params.p === "string" ? params.p : null;
  const initialMode = (await resolveModelConfig()) ? "live" : "demo";
  return <Workbench initialProjectId={initialProjectId} initialMode={initialMode} />;
}
