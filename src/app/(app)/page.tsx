import Link from "next/link";
import { ArrowRight, CircleCheck } from "lucide-react";
import { pageActor } from "@/lib/session";
import { getDashboard, getMyQueue, getNeedsAttention } from "@/lib/queries/dashboard";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StageBadge } from "@/components/status";
import { StageCompletionChart } from "@/components/dashboard/stage-completion-chart";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { formatDateTime } from "@/lib/labels";

export const dynamic = "force-dynamic";

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

export default async function DashboardPage() {
  const actor = await pageActor();
  const [d, attention, queue] = await Promise.all([getDashboard(), getNeedsAttention(), getMyQueue(actor.stageIds)]);
  const t = d.totals;

  const readyPct = pct(t.liveReady, t.pages);
  const mix: Record<string, number> = {
    LIVE_READY: t.liveReady,
    IN_PROGRESS: t.inProgress,
    CHANGES_REQUESTED: t.changesRequested,
    NOT_STARTED: t.notStarted,
  };
  const hasQueue = actor.stageIds.length > 0;
  let step = 0;

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Go-live dashboard"
        description={`Where each of the ${t.pages} gs-it.ae website pages sits in the approval chain.`}
        actions={
          <Link href="/pages" className={buttonVariants({ variant: "outline" })}>
            View all pages <ArrowRight />
          </Link>
        }
      />

      {/* Overall progress */}
      <Card>
        <CardContent className="grid gap-6 md:grid-cols-[minmax(0,15rem)_1fr] md:items-center">
          <div>
            <div className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Ready to go live</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-4xl font-semibold tabular-nums">{readyPct}%</span>
              <span className="text-sm text-muted-foreground tabular-nums">
                {t.liveReady} of {t.pages} pages
              </span>
            </div>
          </div>
          <div className="grid gap-3">
            <StackedBar total={t.pages} parts={mix} className="h-3" />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SEGMENTS.map((sg) => (
                <Link
                  key={sg.key}
                  href={`/pages?status=${sg.key}`}
                  className="group rounded-lg border px-3 py-2 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:bg-muted/50 hover:shadow-sm"
                >
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span className={cn("inline-block size-2.5 rounded-sm", sg.cls)} aria-hidden />
                    {sg.label}
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-1.5">
                    <span className="text-xl font-semibold tabular-nums">{mix[sg.key]}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{pct(mix[sg.key], t.pages)}%</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Pipeline: one row, scrolls sideways on small screens */}
      <Card>
        <CardHeader>
          <CardTitle>Approval pipeline</CardTitle>
          <CardDescription>Pages waiting at each stage now. The bar shows how many pages have cleared the stage.</CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="-mx-1 grid auto-cols-[minmax(7rem,1fr)] grid-flow-col gap-2 overflow-x-auto px-1 pb-1">
            {d.pipeline.map((s) => {
              const label = s.isOptional ? "Optional" : `Stage ${++step}`;
              return (
                <li key={s.key} className="min-w-0">
                  <Link
                    href={`/pages?stage=${s.key}`}
                    className={cn(
                      "group flex h-full flex-col rounded-lg border bg-background/60 p-2.5 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:bg-muted/50 hover:shadow-sm",
                      s.isOptional && "border-dashed border-foreground/25",
                    )}
                  >
                    <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{label}</span>
                    <span className="mt-0.5 line-clamp-2 text-sm leading-tight font-medium" title={s.name}>{s.name}</span>
                    <span className="truncate text-xs text-muted-foreground" title={s.team}>{s.team}</span>
                    <span className={cn("mt-3 text-2xl font-semibold tabular-nums", !s.waiting && "text-muted-foreground/60")}>{s.waiting}</span>
                    <span className="text-xs text-muted-foreground">waiting</span>
                    <span className="mt-auto pt-3">
                      <span className="block h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                        <span className="block h-full rounded-full bg-st-ready" style={{ width: `${s.clearedPct}%` }} />
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground tabular-nums">{s.clearedPct}% cleared</span>
                    </span>
                  </Link>
                </li>
              );
            })}
            <li className="min-w-0">
              <Link
                href="/pages?status=LIVE_READY"
                className="flex h-full flex-col rounded-lg border border-st-ready/40 bg-st-ready/5 p-2.5 transition-all hover:-translate-y-0.5 hover:bg-st-ready/10 hover:shadow-sm"
              >
                <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Finish</span>
                <span className="mt-0.5 flex items-center gap-1 text-sm font-medium text-st-ready-text">
                  <CircleCheck className="size-4" /> Live-ready
                </span>
                <span className="text-xs text-muted-foreground">all mandatory stages</span>
                <span className="mt-3 text-2xl font-semibold tabular-nums">{t.liveReady}</span>
                <span className="text-xs text-muted-foreground">pages</span>
                <span className="mt-auto pt-3 text-xs text-muted-foreground tabular-nums">{readyPct}% of all pages</span>
              </Link>
            </li>
          </ol>
        </CardContent>
      </Card>

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="grid gap-6 lg:col-span-2">
          {/* Progress by category */}
          <Card>
            <CardHeader>
              <CardTitle>Progress by category</CardTitle>
              <CardDescription>Pages per category and how far they are.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              <CategoryLegend />
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr className="border-b">
                      <th className="py-2 text-left font-medium">Category</th>
                      <th className="py-2 text-right font-medium">Pages</th>
                      <th className="py-2 text-right font-medium">Ready</th>
                      <th className="py-2 text-right font-medium">Open</th>
                      <th className="w-[40%] py-2 pl-4 text-left font-medium">Status mix</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.categories.map((c) => (
                      <tr key={c.id} className="border-b last:border-0 hover:bg-muted/40">
                        <td className="py-2">
                          <Link className="hover:underline" href={`/pages?category=${c.id}`}>{c.name}</Link>
                        </td>
                        <td className="py-2 text-right tabular-nums">{c.pages}</td>
                        <td className="py-2 text-right tabular-nums">{c.ready}</td>
                        <td className="py-2 text-right tabular-nums">{c.open}</td>
                        <td className="py-2 pl-4">
                          <StackedBar total={c.pages} parts={c.byStatus} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Stage completion</CardTitle>
              <CardDescription>Pages approved at each stage (of {t.pages}).</CardDescription>
            </CardHeader>
            <CardContent>
              <StageCompletionChart total={t.pages} data={d.pipeline.map((s) => ({ name: s.name, approved: s.approved, isOptional: s.isOptional }))} />
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6">
          {/* My queue — only for people assigned to a stage */}
          {hasQueue && (
            <Card>
              <CardHeader>
                <CardTitle>My queue</CardTitle>
                <CardDescription>
                  {queue.count} page{queue.count === 1 ? "" : "s"} waiting on your stage{actor.stageIds.length > 1 ? "s" : ""}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {queue.items.length ? (
                  <ul className="-mx-2 grid gap-0.5">
                    {queue.items.map((q) => (
                      <li key={q.id}>
                        <Link href={`/pages/${q.page.id}`} className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-muted">
                          <span className="min-w-0 truncate text-sm">
                            <span className="mr-1.5 font-mono text-xs text-muted-foreground">{q.page.code}</span>
                            {q.page.title}
                          </span>
                          <StageBadge status={q.status} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">Nothing waiting on you.</p>
                )}
                {queue.count > queue.items.length && (
                  <Link href={`/pages?stage=${queue.items[0]?.stage.key ?? ""}`} className="mt-2 inline-block text-xs text-primary hover:underline">
                    + {queue.count - queue.items.length} more
                  </Link>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                Needs attention
                {attention.length > 0 && (
                  <span className="rounded-full bg-st-changes/10 px-2 py-0.5 text-xs font-medium text-st-changes-text tabular-nums">{attention.length}</span>
                )}
              </CardTitle>
              <CardDescription>Stages where changes were requested.</CardDescription>
            </CardHeader>
            <CardContent>
              {attention.length ? (
                <ul className="-mx-2 grid gap-0.5">
                  {attention.map((a) => (
                    <li key={a.id}>
                      <Link href={`/pages/${a.page.id}`} className="block rounded-md px-2 py-2 transition-colors hover:bg-muted">
                        <span className="flex items-start justify-between gap-2">
                          <span className="min-w-0 truncate text-sm font-medium">
                            <span className="mr-1.5 font-mono text-xs font-normal text-muted-foreground">{a.page.code}</span>
                            {a.page.title}
                          </span>
                          <span className="shrink-0 text-xs text-muted-foreground">{a.stage.name}</span>
                        </span>
                        {a.lastComment && <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">“{a.lastComment}”</span>}
                        <span className="mt-0.5 block text-[11px] text-muted-foreground/80">{formatDateTime(a.updatedAt)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CircleCheck className="size-4 text-st-ready" /> No pages have changes requested.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

const SEGMENTS = [
  { key: "LIVE_READY", label: "Live-ready", cls: "bg-st-ready" },
  { key: "IN_PROGRESS", label: "In progress", cls: "bg-st-progress" },
  { key: "CHANGES_REQUESTED", label: "Changes requested", cls: "bg-st-changes" },
  { key: "NOT_STARTED", label: "Not started", cls: "bg-st-idle" },
] as const;

function CategoryLegend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {SEGMENTS.map((s) => (
        <span key={s.key} className="inline-flex items-center gap-1.5">
          <span className={cn("inline-block size-2.5 rounded-sm", s.cls)} /> {s.label}
        </span>
      ))}
    </div>
  );
}

function StackedBar({ total, parts, className }: { total: number; parts: Record<string, number>; className?: string }) {
  const summary = SEGMENTS.map((s) => `${s.label}: ${parts[s.key] ?? 0}`).join(", ");
  return (
    <div className={cn("flex h-2.5 w-full gap-[2px] overflow-hidden rounded bg-muted", className)} role="img" aria-label={summary} title={summary}>
      {SEGMENTS.filter((s) => parts[s.key]).map((s) => (
        <div key={s.key} className={cn("h-full first:rounded-l last:rounded-r", s.cls)} style={{ width: `${(parts[s.key] / Math.max(total, 1)) * 100}%` }} />
      ))}
    </div>
  );
}
