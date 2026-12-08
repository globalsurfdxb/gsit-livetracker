import { pageActor } from "@/lib/session";
import { prisma } from "@/lib/db";
import { getStagesMeta, listPages } from "@/lib/queries/pages";
import { PagesTable } from "@/components/pages/pages-table";

export const dynamic = "force-dynamic";

export default async function PagesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; stage?: string; status?: string }>;
}) {
  const actor = await pageActor();
  const [sp, rows, stages, categories] = await Promise.all([
    searchParams,
    listPages(),
    getStagesMeta(),
    prisma.category.findMany({ orderBy: { order: "asc" }, include: { sections: { orderBy: { order: "asc" } } } }),
  ]);
  return (
    <PagesTable
      rows={rows}
      stages={stages}
      categories={categories.map((c) => ({ id: c.id, name: c.name, sections: c.sections.map((s) => ({ id: s.id, name: s.name })) }))}
      initial={{ q: sp.q ?? "", category: sp.category ?? "", stage: sp.stage ?? "", status: sp.status ?? "" }}
      canAddPages={actor.role !== "VIEWER"}
    />
  );
}
