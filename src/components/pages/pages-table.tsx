"use client";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  createColumnHelper,
  getCoreRowModel,
  getFilteredRowModel,
  useReactTable,
  type ColumnFiltersState,
  type FilterFn,
} from "@tanstack/react-table";
import { Download, Search } from "lucide-react";
import type { PageListRow, StageMeta } from "@/lib/queries/pages";
import { Input } from "@/components/ui/input";
import { buttonVariants } from "@/components/ui/button";
import { StageDots, StageLegend, StatusPill } from "@/components/status";
import { PAGE_STATUS_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { AddPageDialog } from "./add-page-dialog";

export interface CategoryOption {
  id: string;
  name: string;
  sections: { id: string; name: string }[];
}

const col = createColumnHelper<PageListRow>();
const includesFn: FilterFn<PageListRow> = (row, id, value) => (row.getValue(id) as string[]).includes(value as string);
const globalFn: FilterFn<PageListRow> = (row, _id, value) => {
  const q = String(value).trim().toLowerCase();
  return !q || row.original.title.toLowerCase().includes(q) || row.original.code.toLowerCase().startsWith(q);
};

export const selectCls =
  "h-8 rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

export function PagesTable({
  rows,
  stages,
  categories,
  initial,
  canAddPages,
}: {
  rows: PageListRow[];
  stages: StageMeta[];
  categories: CategoryOption[];
  initial: { q: string; category: string; stage: string; status: string };
  canAddPages: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = useState(initial.q);
  const [category, setCategory] = useState(initial.category);
  const [stage, setStage] = useState(initial.stage);
  const [status, setStatus] = useState(initial.status);

  const query = useMemo(() => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (category) p.set("category", category);
    if (stage) p.set("stage", stage);
    if (status) p.set("status", status);
    return p.toString();
  }, [q, category, stage, status]);

  // Keep the URL in step with the filters (shareable links, back button, export).
  useEffect(() => {
    const t = setTimeout(() => router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false }), 250);
    return () => clearTimeout(t);
  }, [query, pathname, router]);

  const columns = useMemo(
    () => [
      col.accessor("code", { header: "Code" }),
      col.accessor("title", { header: "Page" }),
      col.accessor("categoryId", { header: "Category", filterFn: "equals" }),
      col.accessor("waitingAt", { header: "Waiting at", filterFn: includesFn }),
      col.accessor("stages", { header: "Stages" }),
      col.accessor("status", { header: "Status", filterFn: "equals" }),
    ],
    [],
  );
  const columnFilters: ColumnFiltersState = useMemo(
    () =>
      [
        category && { id: "categoryId", value: category },
        stage && { id: "waitingAt", value: stage },
        status && { id: "status", value: status },
      ].filter(Boolean) as ColumnFiltersState,
    [category, stage, status],
  );

  const table = useReactTable({
    data: rows,
    columns,
    state: { columnFilters, globalFilter: q },
    globalFilterFn: globalFn,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });
  const visible = table.getRowModel().rows.map((r) => r.original);
  const filtered = !!(q || category || stage || status);

  let lastGroup = "";
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Pages</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Showing {visible.length} of {rows.length} pages
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a className={buttonVariants({ variant: "outline" })} href={`/api/export.csv${query ? `?${query}` : ""}`}>
            <Download /> CSV
          </a>
          <a className={buttonVariants({ variant: "outline" })} href={`/api/export.xlsx${query ? `?${query}` : ""}`}>
            <Download /> Excel
          </a>
          {canAddPages && <AddPageDialog categories={categories} pages={rows} />}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3 shadow-xs">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2 top-2 size-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title or code" className="pl-8" aria-label="Search pages" />
        </div>
        <select aria-label="Category" className={selectCls} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select aria-label="Waiting at stage" className={selectCls} value={stage} onChange={(e) => setStage(e.target.value)}>
          <option value="">Waiting at any stage</option>
          {stages.map((s) => (
            <option key={s.key} value={s.key}>
              Waiting at {s.name}{s.isOptional ? " (optional)" : ""}
            </option>
          ))}
        </select>
        <select aria-label="Status" className={selectCls} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Any status</option>
          {Object.entries(PAGE_STATUS_LABEL).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
        {filtered && (
          <button
            className="text-sm text-muted-foreground underline-offset-4 hover:underline"
            onClick={() => {
              setQ("");
              setCategory("");
              setStage("");
              setStatus("");
            }}
          >
            Clear filters
          </button>
        )}
        <div className="ml-auto hidden lg:block">
          <StageLegend />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card shadow-xs sm:overflow-x-visible">
        <table className="w-full text-sm">
          <thead className="sticky top-16 z-10 bg-muted text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-left font-medium w-20">Code</th>
              <th className="px-3 py-2 text-left font-medium">Page</th>
              <th className="px-3 py-2 text-left font-medium hidden sm:table-cell" title={stages.map((s) => s.name).join(" → ")}>
                {stages.map((s) => s.name.slice(0, 1)).join(" ")}
              </th>
              <th className="px-3 py-2 text-left font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const group = `${r.category}|${r.section}`;
              const header = group !== lastGroup;
              lastGroup = group;
              return (
                <Fragment key={r.id}>
                  {header && (
                    <tr className="border-t bg-primary/[0.04]">
                      <td colSpan={4} className="px-3 py-2 text-xs font-semibold text-primary">
                        {r.category}
                        {r.section && <span className="text-muted-foreground"> › {r.section}</span>}
                      </td>
                    </tr>
                  )}
                  <tr className="border-t transition-colors hover:bg-muted/40">
                    <td className="px-3 py-2 font-mono text-xs text-muted-foreground whitespace-nowrap">{r.code}</td>
                    <td className="px-3 py-2">
                      <Link
                        href={`/pages/${r.id}`}
                        className={cn("hover:underline", r.level === 1 && "font-medium")}
                        style={{ paddingLeft: `${(r.level - 1) * 1.25}rem` }}
                      >
                        {r.level > 1 && <span className="mr-1 text-muted-foreground">↳</span>}
                        {r.title}
                      </Link>
                      {r.isCustom && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">custom</span>}
                      <div className="mt-1 sm:hidden">
                        <StageDots stages={stages} values={r.stages} />
                      </div>
                    </td>
                    <td className="px-3 py-2 hidden sm:table-cell">
                      <StageDots stages={stages} values={r.stages} />
                    </td>
                    <td className="px-3 py-2">
                      <StatusPill status={r.status} />
                    </td>
                  </tr>
                </Fragment>
              );
            })}
            {!visible.length && (
              <tr>
                <td colSpan={4} className="px-3 py-10 text-center text-muted-foreground">
                  No pages match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
