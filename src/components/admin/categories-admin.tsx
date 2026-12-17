"use client";
import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api-client";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface SectionRow {
  id: string;
  name: string;
  pages: number;
}
interface CategoryRow {
  id: string;
  name: string;
  pages: number;
  sections: SectionRow[];
}
type Run = (fn: () => Promise<unknown>, success?: string) => Promise<boolean>;

function useRun(): { run: Run; busy: boolean } {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<unknown>, success?: string) {
    setBusy(true);
    try {
      await fn();
      if (success) toast.success(success);
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    } finally {
      setBusy(false);
      startTransition(() => router.refresh());
    }
  }
  return { run, busy: busy || pending };
}

/** A name field that saves when it loses focus (or on Enter) if the text changed. */
function NameField({ value, label, onSave, className }: { value: string; label: string; onSave: (v: string) => void; className?: string }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const save = () => {
    const v = text.trim();
    if (v.length >= 2 && v !== value) onSave(v);
    else setText(value);
  };
  return (
    <Input
      aria-label={label}
      value={text}
      className={className}
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
    />
  );
}

function AddForm({ placeholder, onAdd, busy }: { placeholder: string; onAdd: (name: string) => Promise<boolean>; busy: boolean }) {
  const [name, setName] = useState("");
  return (
    <form
      className="flex gap-1"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await onAdd(name.trim())) setName("");
      }}
    >
      <Input placeholder={placeholder} value={name} onChange={(e) => setName(e.target.value)} />
      <Button size="sm" type="submit" variant="outline" disabled={busy || name.trim().length < 2}>
        <Plus /> Add
      </Button>
    </form>
  );
}

const pagesLabel = (n: number) => `${n} page${n === 1 ? "" : "s"}`;

export function CategoriesAdmin({ categories }: { categories: CategoryRow[] }) {
  const { run, busy } = useRun();

  function move(i: number, dir: -1 | 1) {
    const ids = categories.map((c) => c.id);
    [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
    void run(() => api("/api/categories/reorder", "POST", { ids }));
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Categories"
        description="Rename, reorder, add or remove the categories and sections pages are filed under. A category or section can only be deleted once it has no pages."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        {categories.map((c, i) => (
          <Card key={c.id} size="sm">
            <CardHeader className="flex items-center gap-1">
              <NameField
                value={c.name}
                label={`Category name: ${c.name}`}
                className="font-medium"
                onSave={(name) => void run(() => api(`/api/categories/${c.id}`, "PATCH", { name }), "Category renamed")}
              />
              <Link href={`/pages?category=${c.id}`} className="shrink-0 px-1 text-xs whitespace-nowrap text-muted-foreground hover:underline">
                {pagesLabel(c.pages)}
              </Link>
              <Button size="icon-sm" variant="ghost" aria-label="Move category up" disabled={busy || i === 0} onClick={() => move(i, -1)}>
                <ArrowUp />
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Move category down"
                disabled={busy || i === categories.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown />
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Delete category"
                title={c.pages ? "Move or delete its pages first" : "Delete category"}
                className="text-muted-foreground hover:text-destructive"
                disabled={busy || c.pages > 0}
                onClick={() => {
                  if (confirm(`Delete the category "${c.name}" and its sections? This cannot be undone.`)) {
                    void run(() => api(`/api/categories/${c.id}`, "DELETE"), "Category deleted");
                  }
                }}
              >
                <Trash2 />
              </Button>
            </CardHeader>
            <CardContent className="grid gap-2">
              <p className="text-xs font-medium text-muted-foreground">Sections</p>
              {c.sections.length ? (
                <ul className="grid gap-1">
                  {c.sections.map((s) => (
                    <li key={s.id} className="flex items-center gap-1">
                      <NameField
                        value={s.name}
                        label={`Section name: ${s.name}`}
                        className="h-7 text-sm"
                        onSave={(name) => void run(() => api(`/api/sections/${s.id}`, "PATCH", { name }), "Section renamed")}
                      />
                      <span className="w-16 shrink-0 text-right text-xs text-muted-foreground">{pagesLabel(s.pages)}</span>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label="Delete section"
                        title={s.pages ? "Move or delete its pages first" : "Delete section"}
                        className="text-muted-foreground hover:text-destructive"
                        disabled={busy || s.pages > 0}
                        onClick={() => {
                          if (confirm(`Delete the section "${s.name}"? This cannot be undone.`)) {
                            void run(() => api(`/api/sections/${s.id}`, "DELETE"), "Section deleted");
                          }
                        }}
                      >
                        <Trash2 />
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No sections.</p>
              )}
              <AddForm
                placeholder="New section"
                busy={busy}
                onAdd={(name) => run(() => api(`/api/categories/${c.id}/sections`, "POST", { name }), "Section added")}
              />
            </CardContent>
          </Card>
        ))}
      </div>

      <Card size="sm" className="max-w-xl">
        <CardContent className="grid gap-2">
          <p className="text-sm font-medium">Add a category</p>
          <AddForm placeholder="Category name" busy={busy} onAdd={(name) => run(() => api("/api/categories", "POST", { name }), "Category added")} />
        </CardContent>
      </Card>
    </div>
  );
}
