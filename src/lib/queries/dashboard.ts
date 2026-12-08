import { prisma } from "@/lib/db";
import type { PageStatus, StageStatus } from "@/lib/workflow/rules";

export interface DashboardData {
  totals: { pages: number; liveReady: number; inProgress: number; changesRequested: number; notStarted: number };
  pipeline: {
    stageId: string;
    key: string;
    name: string;
    team: string;
    isOptional: boolean;
    waiting: number;
    approved: number;
    clearedPct: number;
  }[];
  categories: { id: string; name: string; pages: number; ready: number; open: number; byStatus: Record<PageStatus, number> }[];
}

const OPEN: StageStatus[] = ["PENDING", "IN_REVIEW", "CHANGES_REQUESTED"];

/** Aggregated counts in ONE SQL statement (two GROUP BYs joined with UNION ALL). */
export async function getDashboard(): Promise<DashboardData> {
  const [rows, stages, categories] = await Promise.all([
    prisma.$queryRaw<{ kind: "stage" | "page"; k1: string; k2: string; n: number }[]>`
      SELECT 'stage' AS kind, ps."stageId" AS k1, ps."status"::text AS k2, count(*)::int AS n
        FROM "PageStage" ps
       GROUP BY ps."stageId", ps."status"
      UNION ALL
      SELECT 'page' AS kind, p."categoryId" AS k1, p."status"::text AS k2, count(*)::int AS n
        FROM "Page" p
       GROUP BY p."categoryId", p."status"`,
    prisma.stage.findMany({ where: { isActive: true }, orderBy: { order: "asc" } }),
    prisma.category.findMany({ orderBy: { order: "asc" } }),
  ]);

  const pageRows = rows.filter((r) => r.kind === "page");
  const stageRows = rows.filter((r) => r.kind === "stage");
  const total = pageRows.reduce((a, r) => a + r.n, 0);
  const sumStatus = (s: PageStatus) => pageRows.filter((r) => r.k2 === s).reduce((a, r) => a + r.n, 0);

  return {
    totals: {
      pages: total,
      liveReady: sumStatus("LIVE_READY"),
      inProgress: sumStatus("IN_PROGRESS"),
      changesRequested: sumStatus("CHANGES_REQUESTED"),
      notStarted: sumStatus("NOT_STARTED"),
    },
    pipeline: stages.map((s) => {
      const mine = stageRows.filter((r) => r.k1 === s.id);
      const approved = mine.filter((r) => r.k2 === "APPROVED").reduce((a, r) => a + r.n, 0);
      return {
        stageId: s.id,
        key: s.key,
        name: s.name,
        team: s.team,
        isOptional: s.isOptional,
        waiting: mine.filter((r) => OPEN.includes(r.k2 as StageStatus)).reduce((a, r) => a + r.n, 0),
        approved,
        clearedPct: total ? Math.round((approved / total) * 100) : 0,
      };
    }),
    categories: categories.map((c) => {
      const mine = pageRows.filter((r) => r.k1 === c.id);
      const byStatus = { NOT_STARTED: 0, IN_PROGRESS: 0, CHANGES_REQUESTED: 0, LIVE_READY: 0 } as Record<PageStatus, number>;
      for (const r of mine) byStatus[r.k2 as PageStatus] += r.n;
      const pages = mine.reduce((a, r) => a + r.n, 0);
      return { id: c.id, name: c.name, pages, ready: byStatus.LIVE_READY, open: pages - byStatus.LIVE_READY, byStatus };
    }),
  };
}

export async function getNeedsAttention(limit = 12) {
  return prisma.pageStage.findMany({
    where: { status: "CHANGES_REQUESTED" },
    orderBy: { updatedAt: "desc" },
    take: limit,
    select: {
      id: true,
      lastComment: true,
      updatedAt: true,
      page: { select: { id: true, code: true, title: true } },
      stage: { select: { name: true, team: true, isOptional: true } },
    },
  });
}

export async function getMyQueue(stageIds: string[], limit = 10) {
  if (!stageIds.length) return { count: 0, items: [] };
  const where = { stageId: { in: stageIds }, status: { in: OPEN } };
  const [count, items] = await Promise.all([
    prisma.pageStage.count({ where }),
    prisma.pageStage.findMany({
      where,
      orderBy: [{ status: "desc" }, { page: { sortOrder: "asc" } }],
      take: limit,
      select: {
        id: true,
        status: true,
        page: { select: { id: true, code: true, title: true } },
        stage: { select: { key: true, name: true } },
      },
    }),
  ]);
  return { count, items };
}
