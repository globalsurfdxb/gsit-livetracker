"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api-client";
import type { PageListRow } from "@/lib/queries/pages";
import type { CategoryOption } from "./pages-table";
import { selectCls } from "./pages-table";

export function AddPageDialog({ categories, pages }: { categories: CategoryOption[]; pages: PageListRow[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [parentId, setParentId] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [sectionId, setSectionId] = useState("");
  const [busy, setBusy] = useState(false);
  const parent = pages.find((p) => p.id === parentId);
  const sections = useMemo(() => categories.find((c) => c.id === categoryId)?.sections ?? [], [categories, categoryId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const page = await api<{ id: string; code: string }>("/api/pages", "POST", {
        title,
        parentId: parentId || null,
        categoryId: parent?.categoryId ?? categoryId,
        sectionId: parent ? parent.sectionId : sectionId || null,
      });
      toast.success(`Page ${page.code} added`);
      setOpen(false);
      setTitle("");
      setParentId("");
      router.push(`/pages/${page.id}`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <Plus /> Add page
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Add page</DialogTitle>
            <DialogDescription>For pages not in the Excel menu. Custom pages get a “C” code, e.g. 10.C1.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="np-title">Title</Label>
            <Input id="np-title" value={title} onChange={(e) => setTitle(e.target.value)} required minLength={2} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="np-parent">Parent page (optional)</Label>
            <select id="np-parent" className={selectCls} value={parentId} onChange={(e) => setParentId(e.target.value)}>
              <option value="">— none (top-level menu page) —</option>
              {pages
                .filter((p) => p.level < 3)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {"  ".repeat(p.level - 1)}
                    {p.code} {p.title}
                  </option>
                ))}
            </select>
          </div>
          {!parent && (
            <>
              <div className="grid gap-1.5">
                <Label htmlFor="np-cat">Category</Label>
                <select
                  id="np-cat"
                  className={selectCls}
                  value={categoryId}
                  onChange={(e) => {
                    setCategoryId(e.target.value);
                    setSectionId("");
                  }}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="np-sec">Section</Label>
                <select id="np-sec" className={selectCls} value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
                  <option value="">— none —</option>
                  {sections.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
            </>
          )}
          {parent && <p className="text-xs text-muted-foreground">Category and section follow the parent: {parent.category} › {parent.section}</p>}
          <DialogFooter>
            <Button type="submit" disabled={busy}>{busy ? "Adding…" : "Add page"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
