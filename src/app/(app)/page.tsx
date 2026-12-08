import Link from "next/link";
import { ArrowRight, CircleCheck, CircleDashed, CircleDot, RotateCcw, Layers } from "lucide-react";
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

  const kpis = [
    { label: "Total pages", value: t.pages, sub: "in the website menu", Icon: Layers, cls: "text-foreground", href: "/pages" },
    { label: "Live-ready", value: t.liveReady, sub: `${pct(t.liveReady, t.pages)}% of all pages`, Icon: CircleCheck, cls: "text-st-ready-text", href: "/pages?status=LIVE_READY" },
    { label: "In progress", value: t.inProgress, sub: `${pct(t.inProgress, t.pages)}%`, Icon: CircleDot, cls: "text-st-progress-text", href: "/pages?status=IN_PROGRESS" },
    { label: "Changes requested", value: t.changesRequested, sub: `${pct(t.changesRequested, t.pages)}%`, Icon: RotateCcw, cls: "text-st-changes-text", href: "/pages?status=CHANGES_REQUESTED" },
    { label: "Not started", value: t.notStarted, sub: `${pct(t.notStarted, t.pages)}%`, Icon: CircleDashed, cls: "text-st-idle-text", href: "/pages?status=NOT_STARTED" },
  ];

  return (
    <div className="grid gap-8">
      <PageHeader
        title="Go-live dashboard"
        description={`Where each of the ${t.pages} gs-it.ae website pages sits in the approval chain.`}
        actions={
          <Link href="/pages" className={buttonVariants({ variant: "outline" })}>
            View all pages <ArrowRight />
          </Link>
        }
      />

      {/* Pipeline strip */}
      <section aria-label="Pipeline" className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
        {d.pipeline.map((s, i) => (
          <Link
            key={s.key}
            href={`/pages?stage=${s.key}`}
            className={cn(
              "group relative rounded-xl border bg-card p-3 shadow-xs transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-sm",
              s.isOptional && "border-dashed border-foreground/30",
            )}
          >
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{s.isOptional ? "optional" : `Stage ${d.pipeline.filter((x, j) => j <= i && !x.isOptional).length}`}</span>
              <ArrowRight className="size-3 opacity-0 transition-opacity group-hover:opacity-100" />
            </div>
            <div className="mt-1 min-h-[2.5em] text-sm leading-tight font-medium">{s.name}</div>
            <div className="truncate text-xs text-muted-foreground" title={s.team}>{s.team}</div>
            <div className="mt-2 text-2xl font-semibold tabular-nums">{s.waiting}</div>
            <div className="text-xs text-muted-foreground">waiting now</div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
              <div className="h-full rounded-full bg-st-ready" style={{ width: `${s.clearedPct}%` }} />
            </div>
            <div className="mt-1 text-xs text-muted-foreground tabular-nums">{s.clearedPct}% cleared</div>
          </Link>
        ))}
        <Link href="/pages?status=LIVE_READY" className="rounded-xl border border-st-ready/40 bg-st-ready/5 p-3 shadow-xs transition-all hover:-translate-y-0.5 hover:bg-st-ready/10">
          <div className="text-xs text-muted-foreground">Finish</div>
          <div className="mt-1 flex items-center gap-1 text-sm font-medium text-st-ready-text">
            <CircleCheck className="size-4" /> Live-ready
          </div>
          <div className="text-xs text-muted-foreground">all mandatory stages</div>
          <div className="mt-2 text-2xl font-semibold tabular-nums">{t.liveReady}</div>
          <div className="text-xs text-muted-foreground">{pct(t.liveReady, t.pages)}% of pages</div>
        </Link>
      </section>

      {/* KPI cards */}
      <section aria-label="Key figures" className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {kpis.map((k) => (
          <Link key={k.label} href={k.href}>
            <Card size="sm" className="h-full transition-colors hover:bg-muted/50">
              <CardContent>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <k.Icon className={cn("size-3.5", k.cls)} /> {k.label}
                </div>
                <div className="mt-1 text-2xl font-semibold tabular-nums">{k.value}</div>
                <div className="text-xs text-muted-foreground">{k.sub}</div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Progress by category */}
        <Card className="lg:col-span-2">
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
                    <tr key={c.id} className="border-b last:border-0">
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

        {/* My queue */}
        <Card>
          <CardHeader>
            <CardTitle>My queue</CardTitle>
            <CardDescription>
              {actor.stageIds.length
                ? `${queue.count} page${queue.count === 1 ? "" : "s"} waiting on your stage${actor.stageIds.length > 1 ? "s" : ""}`
                : "You are not assigned to any stage."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {queue.items.length ? (
              <ul className="grid gap-1">
                {queue.items.map((q) => (
                  <li key={q.id}>
                    <Link href={`/pages/${q.page.id}`} className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-muted">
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
              <p className="text-sm text-muted-foreground">{actor.stageIds.length ? "Nothing waiting on you." : "Ask an admin to assign you to a stage."}</p>
            )}
            {queue.count > queue.items.length && (
              <p className="mt-2 text-xs text-muted-foreground">+ {queue.count - queue.items.length} more — use the Pages filter.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Needs attention</CardTitle>
            <CardDescription>Stages where changes were requested.</CardDescription>
          </CardHeader>
          <CardContent>
            {attention.length ? (
              <ul className="grid gap-3">
                {attention.map((a) => (
                  <li key={a.id} className="rounded-md border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link href={`/pages/${a.page.id}`} className="text-sm font-medium hover:underline">
                        <span className="mr-1.5 font-mono text-xs text-muted-foreground">{a.page.code}</span>
                        {a.page.title}
                      </Link>
                      <span className="text-xs text-muted-foreground">
                        {a.stage.name} · {a.stage.team}
                      </span>
                    </div>
                    {a.lastComment && <p className="mt-1 text-sm text-muted-foreground whitespace-pre-line">“{a.lastComment}”</p>}
                    <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(a.updatedAt)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No pages have changes requested.</p>
            )}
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

function StackedBar({ total, parts }: { total: number; parts: Record<string, number> }) {
  const summary = SEGMENTS.map((s) => `${s.label}: ${parts[s.key] ?? 0}`).join(", ");
  return (
    <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded" role="img" aria-label={summary} title={summary}>
      {SEGMENTS.filter((s) => parts[s.key]).map((s) => (
        <div key={s.key} className={cn("h-full first:rounded-l last:rounded-r", s.cls)} style={{ width: `${(parts[s.key] / Math.max(total, 1)) * 100}%` }} />
      ))}
    </div>
  );
}
