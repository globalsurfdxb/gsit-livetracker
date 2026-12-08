import { Check, CircleDashed, CircleDot, Lock, RotateCcw, Circle } from "lucide-react";
import { cn } from "@/lib/utils";
import { PAGE_STATUS_LABEL, STAGE_STATUS_LABEL, type PageStatusKey, type StageStatusKey } from "@/lib/labels";

const PAGE_STYLE: Record<PageStatusKey, { cls: string; Icon: typeof Check }> = {
  LIVE_READY: { cls: "text-st-ready-text bg-st-ready/10 ring-st-ready/30", Icon: Check },
  IN_PROGRESS: { cls: "text-st-progress-text bg-st-progress/10 ring-st-progress/30", Icon: CircleDot },
  CHANGES_REQUESTED: { cls: "text-st-changes-text bg-st-changes/10 ring-st-changes/30", Icon: RotateCcw },
  NOT_STARTED: { cls: "text-st-idle-text bg-muted ring-border", Icon: CircleDashed },
};

/** Page status pill — colour is always paired with an icon and a label. */
export function StatusPill({ status, className }: { status: PageStatusKey; className?: string }) {
  const { cls, Icon } = PAGE_STYLE[status];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset", cls, className)}>
      <Icon className="size-3" aria-hidden />
      {PAGE_STATUS_LABEL[status]}
    </span>
  );
}

const STAGE_STYLE: Record<StageStatusKey, { cls: string; Icon: typeof Check }> = {
  APPROVED: { cls: "text-st-ready-text bg-st-ready/10 ring-st-ready/30", Icon: Check },
  IN_REVIEW: { cls: "text-st-progress-text bg-st-progress/10 ring-st-progress/30", Icon: CircleDot },
  PENDING: { cls: "text-foreground bg-background ring-foreground/30", Icon: Circle },
  CHANGES_REQUESTED: { cls: "text-st-changes-text bg-st-changes/10 ring-st-changes/30", Icon: RotateCcw },
  LOCKED: { cls: "text-st-idle-text bg-muted ring-border", Icon: Lock },
};

export function StageBadge({ status }: { status: StageStatusKey }) {
  const { cls, Icon } = STAGE_STYLE[status];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset", cls)}>
      <Icon className="size-3" aria-hidden />
      {STAGE_STATUS_LABEL[status]}
    </span>
  );
}

const DOT: Record<StageStatusKey, string> = {
  APPROVED: "bg-st-ready border-st-ready",
  IN_REVIEW: "bg-st-progress border-st-progress",
  CHANGES_REQUESTED: "bg-st-changes border-st-changes",
  PENDING: "bg-background border-foreground/60",
  LOCKED: "bg-muted border-st-idle",
};

/** One dot per stage; optional stages are dashed. Title gives the text equivalent. */
export function StageDots({
  stages,
  values,
}: {
  stages: { key: string; name: string; isOptional: boolean }[];
  values: Record<string, StageStatusKey | undefined>;
}) {
  return (
    <span className="inline-flex items-center gap-1" role="list" aria-label="Stage progress">
      {stages.map((s) => {
        const v = values[s.key] ?? "LOCKED";
        return (
          <span
            key={s.key}
            role="listitem"
            title={`${s.name}${s.isOptional ? " (optional)" : ""}: ${STAGE_STATUS_LABEL[v]}`}
            aria-label={`${s.name}: ${STAGE_STATUS_LABEL[v]}`}
            className={cn("inline-block size-3 rounded-full border-2", DOT[v], s.isOptional && "border-dashed")}
          />
        );
      })}
    </span>
  );
}

export function StageLegend() {
  const items: StageStatusKey[] = ["APPROVED", "IN_REVIEW", "PENDING", "CHANGES_REQUESTED", "LOCKED"];
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {items.map((k) => (
        <span key={k} className="inline-flex items-center gap-1">
          <span className={cn("inline-block size-2.5 rounded-full border-2", DOT[k])} />
          {STAGE_STATUS_LABEL[k]}
        </span>
      ))}
      <span className="inline-flex items-center gap-1">
        <span className="inline-block size-2.5 rounded-full border-2 border-dashed border-foreground/60" />
        Optional stage
      </span>
    </div>
  );
}
