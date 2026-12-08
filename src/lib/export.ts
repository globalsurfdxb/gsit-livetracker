import ExcelJS from "exceljs";
import { listPages, getStagesMeta, type PageListFilters } from "@/lib/queries/pages";

const STATUS_LABEL: Record<string, string> = {
  NOT_STARTED: "Not started",
  IN_PROGRESS: "In progress",
  CHANGES_REQUESTED: "Changes requested",
  LIVE_READY: "Live-ready",
  LOCKED: "Locked",
  PENDING: "Pending",
  IN_REVIEW: "In review",
  APPROVED: "Approved",
};

export async function exportRows(filters: PageListFilters) {
  const [stages, pages] = await Promise.all([getStagesMeta(), listPages(filters)]);
  const header = [
    "Code", "Title", "Level", "Category", "Section", "Status", "Waiting at",
    ...stages.map((s) => `${s.name}${s.isOptional ? " (optional)" : ""}`),
    "Staging URL", "Live URL", "Old URL",
  ];
  const nameOf = new Map(stages.map((s) => [s.key, s.name]));
  const rows = pages.map((p) => [
    p.code, p.title, p.level, p.category, p.section, STATUS_LABEL[p.status],
    p.waitingAt.map((k) => nameOf.get(k)).join(", "),
    ...stages.map((s) => STATUS_LABEL[p.stages[s.key] ?? "LOCKED"]),
    p.stagingUrl ?? "", p.liveUrl ?? "", p.oldUrl ?? "",
  ]);
  return { header, rows };
}

function csvCell(v: unknown): string {
  let s = String(v ?? "");
  // Neutralise spreadsheet formula injection
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: unknown[], rows: unknown[][]): string {
  return "﻿" + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
}

export async function toXlsx(header: string[], rows: unknown[][]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Go-live tracker");
  ws.addRow(header).font = { bold: true };
  for (const r of rows) ws.addRow(r as ExcelJS.CellValue[]);
  ws.views = [{ state: "frozen", ySplit: 1 }];
  ws.columns.forEach((c, i) => (c.width = i === 1 ? 48 : i < 7 ? 18 : 16));
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: header.length } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}
