import { prisma } from "@/lib/db";
import type { PageStatus, StageStatus } from "@/lib/workflow/rules";

export interface StageMeta {
  id: string;
  key: string;
  name: string;
  team: string;
  order: number;
  isOptional: boolean;
}

export interface PageListRow {
  id: string;
  code: string;
  title: string;
  level: number;
  parentId: string | null;
  categoryId: string;
  category: string;
  sectionId: string | null;
  section: string;
  status: PageStatus;
  currentStageKey: string | null;
  /** keys of stages with open work (pending / in review / changes requested) */
  waitingAt: string[];
  stages: Record<string, StageStatus>;
  stagingUrl: string | null;
  liveUrl: string | null;
  oldUrl: string | null;
  isCustom: boolean;
  sortKey: string;
}

export interface PageListFilters {
  q?: string;
  category?: string;
  stage?: string;
  status?: string;
}

export async function getStagesMeta(): Promise<StageMeta[]> {
  return prisma.stage.findMany({
    where: { isActive: true },
    orderBy: { order: "asc" },
    select: { id: true, key: true, name: true, team: true, order: true, isOptional: true },
  });
}

const OPEN: StageStatus[] = ["PENDING", "IN_REVIEW", "CHANGES_REQUESTED"];

/** All pages in tree order (category → section → page → sub pages), with stage statuses. */
export async function listPages(filters: PageListFilters = {}): Promise<PageListRow[]> {
  const [stages, pages] = await Promise.all([
    getStagesMeta(),
    prisma.page.findMany({
      include: {
        category: { select: { name: true, order: true } },
        section: { select: { name: true, order: true } },
        currentStage: { select: { key: true } },
        stages: { select: { stageId: true, status: true } },
      },
    }),
  ]);
  const keyOf = new Map(stages.map((s) => [s.id, s.key]));
  const byId = new Map(pages.map((p) => [p.id, p]));

  // Sort key: category order / section order / sortOrder of each ancestor, so children follow parents.
  const pad = (n: number) => String(n).padStart(6, "0");
  const chain = (id: string): string => {
    const p = byId.get(id)!;
    const own = pad(p.sortOrder) + p.code;
    return p.parentId ? `${chain(p.parentId)}/${own}` : own;
  };

  let rows: PageListRow[] = pages.map((p) => {
    const st: Record<string, StageStatus> = {};
    for (const s of p.stages) {
      const k = keyOf.get(s.stageId);
      if (k) st[k] = s.status;
    }
    return {
      id: p.id,
      code: p.code,
      title: p.title,
      level: p.level,
      parentId: p.parentId,
      categoryId: p.categoryId,
      category: p.category.name,
      sectionId: p.sectionId,
      section: p.section?.name ?? "",
      status: p.status,
      currentStageKey: p.currentStage?.key ?? null,
      waitingAt: stages.filter((s) => OPEN.includes(st[s.key])).map((s) => s.key),
      stages: st,
      stagingUrl: p.stagingUrl,
      liveUrl: p.liveUrl,
      oldUrl: p.oldUrl,
      isCustom: p.isCustom,
      sortKey: `${pad(p.category.order)}|${pad(p.section?.order ?? 0)}|${chain(p.id)}`,
    };
  });
  rows.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

  const q = filters.q?.trim().toLowerCase();
  if (q) rows = rows.filter((r) => r.title.toLowerCase().includes(q) || r.code.startsWith(q));
  if (filters.category) rows = rows.filter((r) => r.categoryId === filters.category || r.category === filters.category);
  if (filters.stage) rows = rows.filter((r) => r.waitingAt.includes(filters.stage!));
  if (filters.status) rows = rows.filter((r) => r.status === filters.status);
  return rows;
}

export async function getPageDetail(id: string) {
  const page = await prisma.page.findUnique({
    where: { id },
    include: {
      category: true,
      section: true,
      parent: { select: { id: true, code: true, title: true, parent: { select: { id: true, code: true, title: true } } } },
      children: { select: { id: true, code: true, title: true, status: true }, orderBy: { sortOrder: "asc" } },
      stages: {
        include: {
          approvedBy: { select: { name: true } },
          checks: { include: { checkedBy: { select: { name: true } } } },
        },
      },
      activity: {
        orderBy: { createdAt: "desc" },
        take: 200,
        include: { user: { select: { name: true } }, stage: { select: { name: true } } },
      },
    },
  });
  if (!page) return null;
  const stages = await prisma.stage.findMany({
    where: { isActive: true },
    orderBy: { order: "asc" },
    include: {
      checklistItems: { where: { isActive: true }, orderBy: { order: "asc" } },
      assignees: { include: { user: { select: { id: true, name: true } } } },
    },
  });
  return { page, stages };
}

export type PageDetail = NonNullable<Awaited<ReturnType<typeof getPageDetail>>>;
