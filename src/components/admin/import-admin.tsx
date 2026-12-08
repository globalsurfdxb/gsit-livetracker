"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api-client";
import type { MenuDiff } from "@/lib/import/menu";
import { PageHeader } from "@/components/page-header";

export function ImportAdmin() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [diff, setDiff] = useState<MenuDiff | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async (dryRun: boolean) => {
    if (!file) return;
    const fd = new FormData();
    fd.set("file", file);
    setBusy(true);
    try {
      const res = await api<{ diff: MenuDiff; result?: { created: number; updated: number } }>(`/api/import${dryRun ? "?dryRun=1" : ""}`, "POST", fd);
      setDiff(res.diff);
      if (res.result) {
        toast.success(`Import complete: ${res.result.created} created, ${res.result.updated} updated`);
        setFile(null);
        setDiff(null);
        router.refresh();
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Import menu"
        description="Upload the GS IT menu workbook (sheet “Final Menu”). Pages are matched by code; progress on existing pages is kept."
      />

      <Card size="sm">
        <CardContent className="flex flex-wrap items-center gap-3">
          <input
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            aria-label="Excel file"
            className="text-sm file:mr-3 file:rounded-md file:border file:bg-muted file:px-3 file:py-1.5 file:text-sm"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setDiff(null);
            }}
          />
          <Button variant="outline" disabled={!file || busy} onClick={() => send(true)}>
            <Upload /> Preview changes
          </Button>
        </CardContent>
      </Card>

      {diff && (
        <Card>
          <CardHeader>
            <CardTitle>Preview</CardTitle>
            <CardDescription>
              {diff.totals.pages} pages in file — level 1: {diff.totals.level1}, level 2: {diff.totals.level2}, level 3: {diff.totals.level3}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["New", diff.added.length],
                ["Changed", diff.changed.length],
                ["Unchanged", diff.unchanged],
                ["Missing from file", diff.missing.length],
              ].map(([l, v]) => (
                <div key={l} className="rounded-md border p-3">
                  <div className="text-xs text-muted-foreground">{l}</div>
                  <div className="text-xl font-semibold tabular-nums">{v}</div>
                </div>
              ))}
            </div>
            <DiffList title="New pages" items={diff.added.map((r) => `${r.code}  ${r.title}  (${r.category} › ${r.section})`)} />
            <DiffList title="Changed pages" items={diff.changed.map((c) => `${c.row.code}  ${c.changes.join("; ")}`)} />
            <DiffList
              title="Missing from file (kept — not deleted)"
              items={diff.missing.map((m) => `${m.code}  ${m.title}`)}
            />
            <div>
              <Button disabled={busy || (!diff.added.length && !diff.changed.length)} onClick={() => send(false)}>
                Confirm import
              </Button>
              {!diff.added.length && !diff.changed.length && <span className="ml-3 text-sm text-muted-foreground">Nothing to import.</span>}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function DiffList({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <details className="rounded-md border p-3" open={items.length <= 20}>
      <summary className="cursor-pointer text-sm font-medium">
        {title} ({items.length})
      </summary>
      <ul className="mt-2 max-h-72 overflow-auto font-mono text-xs leading-relaxed">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </details>
  );
}
