/**
 * Excel "Final Menu" import — shared by `npm run import:menu` and Admin → Import.
 *
 * Sheet layout: No. | Main Menu | Category | Section | Menu | Sub menu (level 2) | Sub menu second page (level 3)
 * Rows with an empty "No." continue the last numbered row: a level-2 cell adds a child of the last
 * level-1 page; a level-3 cell adds a child of the last level-2 page.
 * Codes: "10" (level 1), "10.4" (4th sub page of 10), "10.4.1".
 */
import ExcelJS from "exceljs";
import type { PrismaClient } from "@prisma/client";
import { recompute } from "@/lib/workflow/service";

export const MENU_SHEET = "Final Menu ";

export interface MenuRow {
  code: string;
  title: string;
  level: 1 | 2 | 3;
  parentCode: string | null;
  category: string;
  section: string;
  mainMenu: string;
  sortOrder: number;
}

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("text" in v && typeof v.text === "string") return v.text;
    if ("result" in v) return String(v.result ?? "");
    return "";
  }
  return String(v);
}

const clean = (v: ExcelJS.CellValue) => cellText(v).replace(/\s+/g, " ").trim();

export async function parseMenuWorkbook(data: ArrayBuffer | Buffer): Promise<MenuRow[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data as ArrayBuffer);
  const ws = wb.getWorksheet(MENU_SHEET) ?? wb.worksheets.find((w) => w.name.trim() === MENU_SHEET.trim());
  if (!ws) throw new Error(`Sheet "${MENU_SHEET.trim()}" not found. Sheets: ${wb.worksheets.map((w) => w.name).join(", ")}`);

  let headerRow = -1;
  ws.eachRow((row, n) => {
    if (headerRow < 0 && clean(row.getCell(1).value) === "No.") headerRow = n;
  });
  if (headerRow < 0) throw new Error('Header row with "No." not found');

  const out: MenuRow[] = [];
  let l1: MenuRow | null = null;
  let l2: MenuRow | null = null;
  let l2Count = 0;
  let l3Count = 0;
  let sort = 0;

  for (let n = headerRow + 1; n <= ws.rowCount; n++) {
    const row = ws.getRow(n);
    const [no, mainMenu, category, section, menu, sub2, sub3] = [1, 2, 3, 4, 5, 6, 7].map((c) => clean(row.getCell(c).value));
    if (!no && !menu && !sub2 && !sub3) continue;

    if (no) {
      if (!/^\d+$/.test(no)) continue; // footnotes etc.
      if (!menu || !category) throw new Error(`Row ${n}: numbered row ${no} needs Category and Menu`);
      l1 = { code: no, title: menu, level: 1, parentCode: null, category, section, mainMenu, sortOrder: ++sort };
      out.push(l1);
      l2 = null;
      l2Count = 0;
    } else if (!l1) {
      throw new Error(`Row ${n}: sub menu before the first numbered row`);
    }

    if (sub2) {
      l2Count++;
      l3Count = 0;
      l2 = { ...l1!, code: `${l1!.code}.${l2Count}`, title: sub2, level: 2, parentCode: l1!.code, sortOrder: ++sort };
      out.push(l2);
    }
    if (sub3) {
      if (!l2) throw new Error(`Row ${n}: level-3 page "${sub3}" has no level-2 parent`);
      l3Count++;
      out.push({ ...l2, code: `${l2.code}.${l3Count}`, title: sub3, level: 3, parentCode: l2.code, sortOrder: ++sort });
    }
  }
  return out;
}

export interface MenuDiff {
  added: MenuRow[];
  changed: { row: MenuRow; changes: string[] }[];
  /** Imported (non-custom) pages in the database that are no longer in the file — never deleted automatically */
  missing: { code: string; title: string }[];
  unchanged: number;
  totals: { pages: number; level1: number; level2: number; level3: number };
}

export async function diffMenu(db: PrismaClient, rows: MenuRow[]): Promise<MenuDiff> {
  const existing = await db.page.findMany({
    include: { category: true, section: true, parent: { select: { code: true } } },
  });
  const byCode = new Map(existing.map((p) => [p.code, p]));
  const inFile = new Set(rows.map((r) => r.code));
  const diff: MenuDiff = {
    added: [],
    changed: [],
    missing: existing.filter((p) => !p.isCustom && !inFile.has(p.code)).map((p) => ({ code: p.code, title: p.title })),
    unchanged: 0,
    totals: {
      pages: rows.length,
      level1: rows.filter((r) => r.level === 1).length,
      level2: rows.filter((r) => r.level === 2).length,
      level3: rows.filter((r) => r.level === 3).length,
    },
  };
  for (const r of rows) {
    const p = byCode.get(r.code);
    if (!p) {
      diff.added.push(r);
      continue;
    }
    const changes: string[] = [];
    if (p.title !== r.title) changes.push(`title: "${p.title}" → "${r.title}"`);
    if (p.category.name !== r.category) changes.push(`category: ${p.category.name} → ${r.category}`);
    if ((p.section?.name ?? "") !== r.section) changes.push(`section: ${p.section?.name ?? "—"} → ${r.section}`);
    if ((p.parent?.code ?? null) !== r.parentCode) changes.push(`parent: ${p.parent?.code ?? "—"} → ${r.parentCode ?? "—"}`);
    if (changes.length) diff.changed.push({ row: r, changes });
    else diff.unchanged++;
  }
  return diff;
}

/** Idempotent upsert of categories, sections and pages keyed on page code. */
export async function applyMenu(db: PrismaClient, rows: MenuRow[], actorId: string | null) {
  return db.$transaction(
    async (tx) => {
      const categoryIds = new Map<string, string>();
      const sectionIds = new Map<string, string>();
      const catOrder = [...new Set(rows.map((r) => r.category))];
      for (const [i, name] of catOrder.entries()) {
        const c = await tx.category.upsert({ where: { name }, create: { name, order: i + 1 }, update: { order: i + 1 } });
        categoryIds.set(name, c.id);
      }
      const secKeys = [...new Map(rows.filter((r) => r.section).map((r) => [`${r.category}|${r.section}`, r])).values()];
      for (const [i, r] of secKeys.entries()) {
        const categoryId = categoryIds.get(r.category)!;
        const s = await tx.section.upsert({
          where: { categoryId_name: { categoryId, name: r.section } },
          create: { categoryId, name: r.section, order: i + 1 },
          update: { order: i + 1 },
        });
        sectionIds.set(`${r.category}|${r.section}`, s.id);
      }

      const before = new Set((await tx.page.findMany({ select: { code: true } })).map((p) => p.code));
      const ids = new Map<string, string>();
      let created = 0;
      let updated = 0;
      // rows are in parent-before-child order
      for (const r of rows) {
        const data = {
          title: r.title,
          level: r.level,
          parentId: r.parentCode ? (ids.get(r.parentCode) ?? null) : null,
          categoryId: categoryIds.get(r.category)!,
          sectionId: r.section ? (sectionIds.get(`${r.category}|${r.section}`) ?? null) : null,
          sortOrder: r.sortOrder * 10,
        };
        const p = await tx.page.upsert({ where: { code: r.code }, create: { code: r.code, ...data }, update: data });
        ids.set(r.code, p.id);
        if (before.has(r.code)) updated++;
        else {
          created++;
          await tx.activityLog.create({
            data: { pageId: p.id, userId: actorId, action: "PAGE_CREATE", comment: "Imported from Excel menu" },
          });
        }
      }
      await recompute(tx, [...ids.values()]);
      return { created, updated, total: rows.length };
    },
    { timeout: 120_000, maxWait: 10_000 },
  );
}
