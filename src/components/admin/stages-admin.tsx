"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { selectCls } from "@/components/pages/pages-table";

interface Item {
  id: string;
  text: string;
  section: string | null;
  detail: string | null;
  isActive: boolean;
}
interface StageRow {
  id: string;
  key: string;
  name: string;
  team: string;
  order: number;
  isOptional: boolean;
  isActive: boolean;
  assigneeIds: string[];
  items: Item[];
}
interface UserOpt {
  id: string;
  name: string;
  role: string;
}

function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, msg?: string) => {
    setBusy(true);
    try {
      await fn();
      if (msg) toast.success(msg);
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    } finally {
      setBusy(false);
      start(() => router.refresh());
    }
  };
  return { run, busy: busy || pending };
}

const REQUIRE_HELP =
  "Pages that have already passed this point: tick to make them go through this stage too; leave unticked to auto-approve it for them (logged as a system approval).";

export function StagesAdmin({ stages, users }: { stages: StageRow[]; users: UserOpt[] }) {
  const { run, busy } = useRun();
  const [requireExisting, setRequireExisting] = useState(false);

  function move(index: number, dir: -1 | 1) {
    const ids = stages.map((s) => s.id);
    const j = index + dir;
    [ids[index], ids[j]] = [ids[j], ids[index]];
    run(() => api("/api/admin/stages/reorder", "POST", { stageIds: ids, requireForExisting: requireExisting }), "Order saved");
  }

  return (
    <div className="grid gap-6">
      <PageHeader title="Stages & checklists" description="The approval chain every page follows. Changes apply to all pages without losing existing progress." />

      <label className="flex items-start gap-2 rounded-md border bg-muted/30 p-3 text-sm">
        <input type="checkbox" className="mt-0.5 size-4" checked={requireExisting} onChange={(e) => setRequireExisting(e.target.checked)} />
        <span>
          <span className="font-medium">Require for existing pages</span> when adding, reordering, activating or making a stage mandatory.
          <span className="block text-xs text-muted-foreground">{REQUIRE_HELP}</span>
        </span>
      </label>

      <div className="grid gap-4">
        {stages.map((s, i) => (
          <StageEditor
            key={s.id}
            stage={s}
            users={users}
            busy={busy}
            run={run}
            requireExisting={requireExisting}
            onUp={i > 0 ? () => move(i, -1) : undefined}
            onDown={i < stages.length - 1 ? () => move(i, 1) : undefined}
          />
        ))}
      </div>

      <NewStage stages={stages} run={run} busy={busy} requireExisting={requireExisting} />
    </div>
  );
}

function StageEditor({
  stage,
  users,
  busy,
  run,
  requireExisting,
  onUp,
  onDown,
}: {
  stage: StageRow;
  users: UserOpt[];
  busy: boolean;
  run: (fn: () => Promise<unknown>, msg?: string) => Promise<boolean>;
  requireExisting: boolean;
  onUp?: () => void;
  onDown?: () => void;
}) {
  const [name, setName] = useState(stage.name);
  const [team, setTeam] = useState(stage.team);
  const [assignees, setAssignees] = useState(stage.assigneeIds);
  const [newItem, setNewItem] = useState("");
  useEffect(() => {
    setName(stage.name);
    setTeam(stage.team);
    setAssignees(stage.assigneeIds);
  }, [stage.name, stage.team, stage.assigneeIds]);

  const url = `/api/admin/stages/${stage.id}`;
  const patch = (body: object, msg = "Stage saved") => run(() => api(url, "PATCH", { requireForExisting: requireExisting, ...body }), msg);
  const dirty = name !== stage.name || team !== stage.team || [...assignees].sort().join() !== [...stage.assigneeIds].sort().join();

  function moveItem(i: number, dir: -1 | 1) {
    const ids = stage.items.map((x) => x.id);
    [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
    run(() => api(`${url}/items/reorder`, "POST", { itemIds: ids }));
  }

  return (
    <Card size="sm" className={cn(!stage.isActive && "opacity-60", stage.isOptional && "border border-dashed border-foreground/25 ring-0")}>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <span className="grid size-6 place-items-center rounded bg-muted text-xs font-medium">{stage.order}</span>
          <CardTitle>{stage.name}</CardTitle>
          <span className="font-mono text-xs text-muted-foreground">{stage.key}</span>
          {stage.isOptional && <span className="text-xs text-muted-foreground">optional</span>}
          {!stage.isActive && <span className="text-xs text-st-changes-text">inactive</span>}
          <span className="ml-auto flex gap-1">
            <Button size="icon-sm" variant="outline" aria-label="Move up" disabled={busy || !onUp} onClick={onUp}>
              <ArrowUp />
            </Button>
            <Button size="icon-sm" variant="outline" aria-label="Move down" disabled={busy || !onDown} onClick={onDown}>
              <ArrowDown />
            </Button>
          </span>
        </div>
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-2">
        <div className="grid content-start gap-3">
          <div className="grid gap-1">
            <Label className="text-xs" htmlFor={`n-${stage.id}`}>Name</Label>
            <Input id={`n-${stage.id}`} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-1">
            <Label className="text-xs" htmlFor={`t-${stage.id}`}>Owner / team</Label>
            <Input id={`t-${stage.id}`} value={team} onChange={(e) => setTeam(e.target.value)} />
          </div>
          <fieldset className="grid gap-1">
            <legend className="mb-1 text-xs font-medium">Assignees (can tick and act on this stage)</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {users.map((u) => (
                <label key={u.id} className="flex items-center gap-1.5 text-sm">
                  <input
                    type="checkbox"
                    className="size-4"
                    checked={assignees.includes(u.id)}
                    onChange={(e) => setAssignees(e.target.checked ? [...assignees, u.id] : assignees.filter((x) => x !== u.id))}
                  />
                  {u.name}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={busy || !dirty} onClick={() => patch({ name, team, assigneeIds: assignees })}>
              Save
            </Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => patch({ isOptional: !stage.isOptional }, "Stage updated")}>
              Make {stage.isOptional ? "mandatory" : "optional"}
            </Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => patch({ isActive: !stage.isActive }, "Stage updated")}>
              {stage.isActive ? "Deactivate" : "Activate"}
            </Button>
          </div>
        </div>

        <div className="grid content-start gap-2">
          <p className="text-xs font-medium">Checklist</p>
          <ul className="grid gap-1">
            {stage.items.map((it, i) => (
              <ItemRow
                key={it.id}
                item={it}
                busy={busy}
                run={run}
                onUp={i > 0 ? () => moveItem(i, -1) : undefined}
                onDown={i < stage.items.length - 1 ? () => moveItem(i, 1) : undefined}
              />
            ))}
          </ul>
          <form
            className="flex gap-1"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await run(() => api(`${url}/items`, "POST", { text: newItem }), "Item added")) setNewItem("");
            }}
          >
            <Input placeholder="New checklist item" value={newItem} onChange={(e) => setNewItem(e.target.value)} />
            <Button size="sm" type="submit" variant="outline" disabled={busy || newItem.trim().length < 2}>
              <Plus /> Add
            </Button>
          </form>
        </div>
      </CardContent>
    </Card>
  );
}

function ItemRow({
  item,
  busy,
  run,
  onUp,
  onDown,
}: {
  item: Item;
  busy: boolean;
  run: (fn: () => Promise<unknown>, msg?: string) => Promise<boolean>;
  onUp?: () => void;
  onDown?: () => void;
}) {
  const [text, setText] = useState(item.text);
  const [section, setSection] = useState(item.section ?? "");
  const [detail, setDetail] = useState(item.detail ?? "");
  useEffect(() => setText(item.text), [item.text]);
  useEffect(() => setSection(item.section ?? ""), [item.section]);
  useEffect(() => setDetail(item.detail ?? ""), [item.detail]);
  const url = `/api/admin/items/${item.id}`;
  const saveOptional = (field: "section" | "detail", value: string) =>
    value.trim() !== ((field === "section" ? item.section : item.detail) ?? "") &&
    run(() => api(url, "PATCH", { [field]: value }), "Item saved");
  return (
    <li className="grid gap-1 rounded-md border p-1.5">
      <div className="flex items-center gap-1">
        <Input
          value={text}
          aria-label="Checklist item text"
          className={cn(!item.isActive && "line-through opacity-60")}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => text.trim() !== item.text && text.trim().length >= 2 && run(() => api(url, "PATCH", { text }), "Item saved")}
        />
        <Button size="icon-sm" variant="ghost" aria-label="Move item up" disabled={busy || !onUp} onClick={onUp}>
          <ArrowUp />
        </Button>
        <Button size="icon-sm" variant="ghost" aria-label="Move item down" disabled={busy || !onDown} onClick={onDown}>
          <ArrowDown />
        </Button>
        <Button size="xs" variant="ghost" disabled={busy} onClick={() => run(() => api(url, "PATCH", { isActive: !item.isActive }))}>
          {item.isActive ? "Deactivate" : "Activate"}
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Delete item"
          title="Delete item"
          className="text-muted-foreground hover:text-destructive"
          disabled={busy}
          onClick={() => {
            if (confirm(`Delete "${item.text}"? Its ticks on every page are removed too. This cannot be undone.`)) {
              void run(() => api(url, "DELETE"), "Item deleted");
            }
          }}
        >
          <Trash2 />
        </Button>
      </div>
      <div className="grid gap-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Input
          value={section}
          placeholder="Subtitle (optional)"
          aria-label="Checklist item subtitle"
          className="h-7 text-xs"
          onChange={(e) => setSection(e.target.value)}
          onBlur={() => saveOptional("section", section)}
        />
        <Input
          value={detail}
          placeholder="Detail: what to verify (optional)"
          aria-label="Checklist item detail"
          className="h-7 text-xs"
          onChange={(e) => setDetail(e.target.value)}
          onBlur={() => saveOptional("detail", detail)}
        />
      </div>
    </li>
  );
}

function NewStage({
  stages,
  run,
  busy,
  requireExisting,
}: {
  stages: StageRow[];
  run: (fn: () => Promise<unknown>, msg?: string) => Promise<boolean>;
  busy: boolean;
  requireExisting: boolean;
}) {
  const [form, setForm] = useState({ key: "", name: "", team: "", isOptional: false, afterStageId: stages.at(-1)?.id ?? "" });
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Add stage</CardTitle>
        <CardDescription>New stages get a row on every page. {REQUIRE_HELP}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end"
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await run(
              () => api("/api/admin/stages", "POST", { ...form, afterStageId: form.afterStageId || null, requireForExisting: requireExisting }),
              "Stage added",
            );
            if (ok) setForm({ ...form, key: "", name: "", team: "" });
          }}
        >
          <div className="grid gap-1">
            <Label className="text-xs" htmlFor="ns-key">Key</Label>
            <Input id="ns-key" placeholder="legal" value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} required />
          </div>
          <div className="grid gap-1">
            <Label className="text-xs" htmlFor="ns-name">Name</Label>
            <Input id="ns-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div className="grid gap-1">
            <Label className="text-xs" htmlFor="ns-team">Owner / team</Label>
            <Input id="ns-team" value={form.team} onChange={(e) => setForm({ ...form, team: e.target.value })} required />
          </div>
          <div className="grid gap-1">
            <Label className="text-xs" htmlFor="ns-after">Insert after</Label>
            <select id="ns-after" className={selectCls} value={form.afterStageId} onChange={(e) => setForm({ ...form, afterStageId: e.target.value })}>
              {stages.map((s) => (
                <option key={s.id} value={s.id}>{s.order}. {s.name}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" className="size-4" checked={form.isOptional} onChange={(e) => setForm({ ...form, isOptional: e.target.checked })} />
              Optional
            </label>
            <Button type="submit" disabled={busy}>Add stage</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
