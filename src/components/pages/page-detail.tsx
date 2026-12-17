"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronDown, ExternalLink, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { StageBadge, StatusPill } from "@/components/status";
import { api, ApiError } from "@/lib/api-client";
import { formatDateTime, type PageStatusKey, type StageStatusKey } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { selectCls } from "./pages-table";

export interface StageCardData {
  id: string;
  key: string;
  name: string;
  team: string;
  isOptional: boolean;
  assignees: string[];
  status: StageStatusKey;
  actionable: boolean;
  canAct: boolean;
  version: string | null;
  lastComment: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  items: {
    id: string;
    text: string;
    section: string | null;
    detail: string | null;
    checked: boolean;
    by: string | null;
    at: string | null;
  }[];
  sendBackTargets: { key: string; name: string }[];
}

interface PageData {
  id: string;
  code: string;
  title: string;
  level: number;
  status: PageStatusKey;
  isCustom: boolean;
  stagingUrl: string | null;
  liveUrl: string | null;
  oldUrl: string | null;
  notes: string | null;
  version: string;
  children: { id: string; code: string; title: string; status: PageStatusKey }[];
}

interface ActivityItem {
  id: string;
  action: string;
  comment: string | null;
  user: string;
  stage: string | null;
  at: string;
}

const ACTION_LABEL: Record<string, string> = {
  CHECK: "ticked",
  UNCHECK: "unticked",
  APPROVE: "approved",
  REQUEST_CHANGES: "requested changes",
  RESOLVE_CHANGES: "marked changes as done",
  SEND_BACK: "sent back",
  REOPEN: "reopened",
  LINK_UPDATE: "updated links",
  PAGE_CREATE: "created the page",
  PAGE_DELETE: "deleted a page",
};

/** Activity entries whose comment a person typed; only these can be deleted. */
const COMMENT_ACTIONS = new Set(["APPROVE", "REQUEST_CHANGES", "RESOLVE_CHANGES", "SEND_BACK", "REOPEN"]);

function DeleteCommentButton({ onDelete, disabled }: { onDelete: () => Promise<boolean>; disabled: boolean }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      title="Delete comment"
      aria-label="Delete comment"
      className="shrink-0 text-muted-foreground hover:text-destructive"
      disabled={disabled}
      onClick={() => {
        if (confirm("Delete this comment? The approval history entry stays; only the comment text is removed.")) void onDelete();
      }}
    >
      <Trash2 />
    </Button>
  );
}

function useAction() {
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
      if (e instanceof ApiError && e.status === 409) startTransition(() => router.refresh());
      return false;
    } finally {
      setBusy(false);
      startTransition(() => router.refresh());
    }
  }
  return { run, busy: busy || pending };
}

export function PageDetailView({
  page,
  breadcrumb,
  stages,
  activity,
  role,
  canDelete,
}: {
  page: PageData;
  breadcrumb: (string | { id: string; label: string })[];
  stages: StageCardData[];
  activity: ActivityItem[];
  role: "ADMIN" | "MEMBER" | "VIEWER";
  canDelete: boolean;
}) {
  const router = useRouter();
  const { run, busy } = useAction();
  const isViewer = role === "VIEWER";
  const linksReady = Boolean(page.stagingUrl?.trim() && page.oldUrl?.trim());

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
          <Link href="/pages" className="hover:underline">Pages</Link>
          {breadcrumb.map((b, i) => (
            <span key={i} className="flex items-center gap-1">
              <span aria-hidden>›</span>
              {typeof b === "string" ? b : <Link href={`/pages/${b.id}`} className="hover:underline">{b.label}</Link>}
            </span>
          ))}
        </nav>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">
            <span className="mr-2 font-mono text-base text-muted-foreground">{page.code}</span>
            {page.title}
          </h1>
          <StatusPill status={page.status} />
          {page.isCustom && <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">custom page</span>}
          {canDelete && (
            <span className="ml-auto" title={page.children.length ? "Delete the sub pages first" : undefined}>
            <Button
              variant="destructive"
              size="sm"
              disabled={busy || page.children.length > 0}
              onClick={async () => {
                if (!confirm(`Delete page ${page.code} "${page.title}"? Its progress and history are removed. This cannot be undone.`)) return;
                const ok = await run(() => api(`/api/pages/${page.id}`, "DELETE"), "Page deleted");
                if (ok) router.push("/pages");
              }}
            >
              <Trash2 /> Delete page
            </Button>
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="grid content-start gap-4 lg:col-span-2">
          {stages.map((s) => (
            <StageCard key={s.id} pageId={page.id} stage={s} isAdmin={role === "ADMIN"} linksReady={linksReady} />
          ))}
        </div>

        <div className="grid content-start gap-4 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:pb-2">
          <LinksCard page={page} readOnly={isViewer} />
          {page.children.length > 0 && (
            <Card size="sm">
              <CardHeader>
                <CardTitle>Sub pages</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="grid gap-1">
                  {page.children.map((c) => (
                    <li key={c.id}>
                      <Link href={`/pages/${c.id}`} className="flex items-center justify-between gap-2 rounded-md px-2 py-1 hover:bg-muted">
                        <span className="min-w-0 truncate text-sm">
                          <span className="mr-1.5 font-mono text-xs text-muted-foreground">{c.code}</span>
                          {c.title}
                        </span>
                        <StatusPill status={c.status} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
          <Card size="sm">
            <CardHeader>
              <CardTitle>Activity</CardTitle>
            </CardHeader>
            <CardContent>
              {activity.length ? (
                <ol className="relative grid gap-3 border-l pl-4">
                  {activity.map((a) => (
                    <li key={a.id} className="relative">
                      <span
                        className={cn(
                          "absolute -left-[21px] top-1.5 size-2.5 rounded-full border-2 border-background",
                          a.action === "APPROVE" ? "bg-st-ready" : a.action === "REQUEST_CHANGES" || a.action === "SEND_BACK" ? "bg-st-changes" : "bg-st-idle",
                        )}
                      />
                      <p className="text-sm">
                        <span className="font-medium">{a.user}</span> {ACTION_LABEL[a.action] ?? a.action.toLowerCase()}
                        {a.stage && <span className="text-muted-foreground"> · {a.stage}</span>}
                      </p>
                      {a.comment && (
                        <div className="group flex items-start gap-1">
                          <p className="min-w-0 flex-1 text-xs text-muted-foreground whitespace-pre-line break-words">{a.comment}</p>
                          {role === "ADMIN" && COMMENT_ACTIONS.has(a.action) && (
                            <DeleteCommentButton
                              disabled={busy}
                              onDelete={() => run(() => api(`/api/activity/${a.id}/comment`, "DELETE"), "Comment deleted")}
                            />
                          )}
                        </div>
                      )}
                      <p className="text-xs text-muted-foreground">{formatDateTime(a.at)}</p>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted-foreground">No activity yet.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function StageCard({
  pageId,
  stage,
  isAdmin,
  linksReady,
}: {
  pageId: string;
  stage: StageCardData;
  isAdmin: boolean;
  linksReady: boolean;
}) {
  const { run, busy } = useAction();
  const blockedByLinks = stage.actionable && stage.canAct && !linksReady;
  const editable = stage.actionable && stage.canAct && linksReady;
  const [open, setOpen] = useState(stage.actionable || stage.status === "CHANGES_REQUESTED");
  const [items, setItems] = useState(stage.items);
  const [comment, setComment] = useState("");
  const [target, setTarget] = useState(stage.sendBackTargets.at(-1)?.key ?? "");
  // Ticks still in flight survive a refresh that lands before their own request finishes.
  const inFlight = useRef(new Map<string, boolean>());
  useEffect(
    () => setItems(stage.items.map((i) => (inFlight.current.has(i.id) ? { ...i, checked: inFlight.current.get(i.id)! } : i))),
    [stage.items],
  );

  const checked = items.filter((i) => i.checked).length;
  const allChecked = checked === items.length;
  const base = `/api/pages/${pageId}/stages/${stage.key}`;

  async function toggle(itemId: string, value: boolean) {
    inFlight.current.set(itemId, value);
    setItems((xs) => xs.map((x) => (x.id === itemId ? { ...x, checked: value } : x)));
    const ok = await run(() => api(`${base}/check`, "POST", { itemId, checked: value }));
    inFlight.current.delete(itemId);
    if (!ok) setItems((xs) => xs.map((x) => (x.id === itemId ? { ...x, checked: !value } : x)));
  }

  return (
    <Card size="sm" className={cn(stage.isOptional && "ring-dashed border border-dashed border-foreground/25 ring-0")}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="-my-1 flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-3 py-1 text-left transition-colors hover:bg-muted/50"
        aria-expanded={open}
      >
        <ChevronDown className={cn("size-4 shrink-0 transition-transform duration-200", !open && "-rotate-90")} />
        <span className="font-medium">{stage.name}</span>
        {stage.isOptional && <span className="text-xs text-muted-foreground">optional</span>}
        <span className="text-xs text-muted-foreground">
          {stage.team}
          {stage.assignees.filter((a) => a !== stage.team).length > 0 &&
            ` · ${stage.assignees.filter((a) => a !== stage.team).join(", ")}`}
        </span>
        <span className="ml-auto flex items-center gap-2">
          {stage.items.length > 0 && stage.status !== "LOCKED" && stage.status !== "APPROVED" && (
            <span className="text-xs tabular-nums text-muted-foreground">
              {checked}/{items.length}
            </span>
          )}
          <StageBadge status={stage.status} />
        </span>
      </button>

      {open && (
        <CardContent className="grid gap-3 border-t pt-3 animate-in fade-in-0 slide-in-from-top-1 duration-200">
          {blockedByLinks && (
            <p className="rounded-md border border-st-changes/40 bg-st-changes/5 px-3 py-2 text-sm">
              Add the Staging URL and Old URL in Links before working on this stage.
            </p>
          )}
          {stage.status === "APPROVED" && (
            <p className="text-xs text-muted-foreground">
              Approved by {stage.approvedBy ?? "—"}
              {stage.approvedAt && ` on ${formatDateTime(stage.approvedAt)}`}
            </p>
          )}
          {stage.lastComment && (
            <div
              className={cn(
                "rounded-md border px-3 py-2 text-sm whitespace-pre-line",
                stage.status === "CHANGES_REQUESTED" && "border-st-changes/40 bg-st-changes/5",
              )}
            >
              <span className="mb-0.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                Latest comment
                {isAdmin && (
                  <DeleteCommentButton
                    disabled={busy}
                    onDelete={() => run(() => api(`${base}/comment`, "DELETE"), "Comment deleted")}
                  />
                )}
              </span>
              {stage.lastComment}
            </div>
          )}

          {items.length > 0 ? (
            <ul className="grid gap-1">
              {items.map((i, idx) => (
                <li key={i.id}>
                  {i.section && i.section !== items[idx - 1]?.section && (
                    <p className={cn("px-2 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase", idx > 0 && "mt-3")}>
                      {i.section}
                    </p>
                  )}
                  <label
                    className={cn(
                      "flex items-start gap-2 rounded-md px-2 py-1.5 text-sm",
                      editable ? "cursor-pointer hover:bg-muted" : "cursor-default",
                    )}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 size-4 shrink-0 accent-[var(--st-ready)]"
                      checked={stage.status === "APPROVED" ? true : i.checked}
                      disabled={!editable}
                      onChange={(e) => toggle(i.id, e.target.checked)}
                    />
                    <span className="min-w-0">
                      <span className={cn("font-medium", !editable && "text-muted-foreground")}>{i.text}</span>
                      {i.detail && <span className="block text-xs leading-relaxed text-muted-foreground">{i.detail}</span>}
                      {i.checked && i.by && (
                        <span className="block text-xs text-muted-foreground">
                          {i.by}
                          {i.at && ` · ${formatDateTime(i.at)}`}
                        </span>
                      )}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No checklist items for this stage.</p>
          )}

          {stage.status === "LOCKED" && (
            <p className="text-xs text-muted-foreground">Opens when the earlier mandatory stages are approved.</p>
          )}
          {stage.actionable && !stage.canAct && (
            <p className="text-xs text-muted-foreground">Only the stage owner{isAdmin ? "" : " or an admin"} can act on this stage.</p>
          )}

          {editable && (
            <div className="grid gap-2 rounded-md bg-muted/40 p-3">
              <Label htmlFor={`c-${stage.key}`} className="text-xs">
                Comment <span className="font-normal text-muted-foreground">(required for request changes / send back)</span>
              </Label>
              <Textarea id={`c-${stage.key}`} rows={2} value={comment} onChange={(e) => setComment(e.target.value)} />
              {stage.status === "CHANGES_REQUESTED" && (
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-st-changes/40 bg-st-changes/5 p-2">
                  <span className="text-xs text-muted-foreground">Changes made? Clear the request and put the stage back in review.</span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="ml-auto"
                    disabled={busy}
                    onClick={async () => {
                      if (await run(() => api(`${base}/resolve-changes`, "POST", { comment, version: stage.version }), "Changes marked as done"))
                        setComment("");
                    }}
                  >
                    Mark changes done
                  </Button>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  disabled={busy || !allChecked}
                  title={allChecked ? undefined : "Tick every checklist item first"}
                  onClick={async () => {
                    if (await run(() => api(`${base}/approve`, "POST", { comment, version: stage.version }), `${stage.name} approved`))
                      setComment("");
                  }}
                >
                  Approve
                </Button>
                <Button
                  variant="outline"
                  disabled={busy || !comment.trim()}
                  onClick={async () => {
                    if (await run(() => api(`${base}/request-changes`, "POST", { comment, version: stage.version }), "Changes requested"))
                      setComment("");
                  }}
                >
                  Request changes
                </Button>
                {stage.sendBackTargets.length > 0 && (
                  <span className="flex items-center gap-1">
                    <select aria-label="Send back to stage" className={selectCls} value={target} onChange={(e) => setTarget(e.target.value)}>
                      {stage.sendBackTargets.map((t) => (
                        <option key={t.key} value={t.key}>{t.name}</option>
                      ))}
                    </select>
                    <Button
                      variant="destructive"
                      disabled={busy || !comment.trim() || !target}
                      onClick={async () => {
                        const name = stage.sendBackTargets.find((t) => t.key === target)?.name;
                        if (!confirm(`Send this page back to ${name}? ${name} and every stage after it are reset.`)) return;
                        if (
                          await run(
                            () => api(`${base}/send-back`, "POST", { toStageKey: target, comment, version: stage.version }),
                            `Sent back to ${name}`,
                          )
                        )
                          setComment("");
                      }}
                    >
                      Send back
                    </Button>
                  </span>
                )}
              </div>
              {!allChecked && <p className="text-xs text-muted-foreground">Approve unlocks when all {items.length} items are ticked.</p>}
            </div>
          )}

          {isAdmin && stage.status === "APPROVED" && (
            <ReopenForm onSubmit={(c) => run(() => api(`${base}/reopen`, "POST", { comment: c }), `${stage.name} reopened`)} busy={busy} />
          )}
        </CardContent>
      )}
    </Card>
  );
}

function ReopenForm({ onSubmit, busy }: { onSubmit: (comment: string) => Promise<boolean>; busy: boolean }) {
  const [show, setShow] = useState(false);
  const [comment, setComment] = useState("");
  if (!show)
    return (
      <button className="justify-self-start text-xs text-muted-foreground underline-offset-4 hover:underline" onClick={() => setShow(true)}>
        Reopen this stage (admin)
      </button>
    );
  return (
    <div className="grid gap-2 rounded-md border p-3">
      <Label className="text-xs">Reason for reopening — later stages with progress are reset</Label>
      <Textarea rows={2} value={comment} onChange={(e) => setComment(e.target.value)} />
      <div className="flex gap-2">
        <Button size="sm" variant="destructive" disabled={busy || !comment.trim()} onClick={async () => (await onSubmit(comment)) && setShow(false)}>
          Reopen
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setShow(false)}>Cancel</Button>
      </div>
    </div>
  );
}

function LinksCard({ page, readOnly }: { page: PageData; readOnly: boolean }) {
  const { run, busy } = useAction();
  const [form, setForm] = useState({
    stagingUrl: page.stagingUrl ?? "",
    oldUrl: page.oldUrl ?? "",
    notes: page.notes ?? "",
  });
  useEffect(
    () => setForm({ stagingUrl: page.stagingUrl ?? "", oldUrl: page.oldUrl ?? "", notes: page.notes ?? "" }),
    [page.stagingUrl, page.oldUrl, page.notes],
  );
  const dirty =
    form.stagingUrl !== (page.stagingUrl ?? "") ||
    form.oldUrl !== (page.oldUrl ?? "") ||
    form.notes !== (page.notes ?? "");
  const fields = [
    { key: "stagingUrl", label: "Staging URL", type: "url", placeholder: "https://", hint: null },
    { key: "oldUrl", label: "Old URL", type: "text", placeholder: "https://  or  #", hint: "No old URL? Enter #" },
  ] as const;
  const openable = (v: string) => /^https?:\/\//i.test(v.trim());

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Links</CardTitle>
        <CardDescription>Both are required before any stage can be worked on. If the page has no old URL, enter #.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => api(`/api/pages/${page.id}`, "PATCH", { ...form, version: page.version }), "Links saved");
          }}
        >
          {fields.map((f) => (
            <div key={f.key} className="grid gap-1">
              <Label htmlFor={f.key} className="text-xs">
                {f.label} <span className="text-destructive" aria-hidden>*</span>
              </Label>
              <div className="flex gap-1">
                <Input
                  id={f.key}
                  type={f.type}
                  placeholder={f.placeholder}
                  value={form[f.key]}
                  aria-invalid={!readOnly && !form[f.key].trim()}
                  readOnly={readOnly}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                />
                <a
                  href={openable(form[f.key]) ? form[f.key] : undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-disabled={!openable(form[f.key])}
                  className={cn(
                    "inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2 text-xs hover:bg-muted",
                    !openable(form[f.key]) && "pointer-events-none opacity-40",
                  )}
                >
                  <ExternalLink className="size-3.5" /> Open
                </a>
              </div>
              {f.hint && !readOnly && <p className="text-xs text-muted-foreground">{f.hint}</p>}
            </div>
          ))}
          <div className="grid gap-1">
            <Label htmlFor="notes" className="text-xs">Notes</Label>
            <Textarea id="notes" rows={3} value={form.notes} readOnly={readOnly} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          {!readOnly && (
            <Button type="submit" disabled={busy || !dirty} className="justify-self-start">
              Save links
            </Button>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
