import { notFound } from "next/navigation";
import { pageActor, canActOnStage } from "@/lib/session";
import { getPageDetail } from "@/lib/queries/pages";
import { PageDetailView, type StageCardData } from "@/components/pages/page-detail";
import type { StageStatusKey } from "@/lib/labels";

export const dynamic = "force-dynamic";

const OPEN: StageStatusKey[] = ["PENDING", "IN_REVIEW", "CHANGES_REQUESTED"];

export default async function PageDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await pageActor();
  const detail = await getPageDetail((await params).id);
  if (!detail) notFound();
  const { page, stages } = detail;

  const stageCards: StageCardData[] = stages.map((s) => {
    const ps = page.stages.find((x) => x.stageId === s.id);
    const status = (ps?.status ?? "LOCKED") as StageStatusKey;
    const checks = new Map(ps?.checks.map((c) => [c.checklistItemId, c]) ?? []);
    return {
      id: s.id,
      key: s.key,
      name: s.name,
      team: s.team,
      isOptional: s.isOptional,
      assignees: s.assignees.map((a) => a.user.name),
      status,
      actionable: OPEN.includes(status),
      canAct: canActOnStage(actor, s.id),
      version: ps?.updatedAt.toISOString() ?? null,
      lastComment: ps?.lastComment ?? null,
      approvedBy: ps?.approvedBy?.name ?? (ps?.status === "APPROVED" ? "System" : null),
      approvedAt: ps?.approvedAt?.toISOString() ?? null,
      items: s.checklistItems.map((i) => {
        const c = checks.get(i.id);
        return {
          id: i.id,
          text: i.text,
          section: i.section,
          detail: i.detail,
          checked: !!c?.checked,
          by: c?.checked ? (c.checkedBy?.name ?? null) : null,
          at: c?.checked && c.checkedAt ? c.checkedAt.toISOString() : null,
        };
      }),
      // Rule 6: earlier mandatory stages only
      sendBackTargets: stages.filter((t) => !t.isOptional && t.order < s.order).map((t) => ({ key: t.key, name: t.name })),
    };
  });

  const breadcrumb = [
    page.category.name,
    ...(page.section ? [page.section.name] : []),
    ...(page.parent?.parent ? [{ id: page.parent.parent.id, label: `${page.parent.parent.code} ${page.parent.parent.title}` }] : []),
    ...(page.parent ? [{ id: page.parent.id, label: `${page.parent.code} ${page.parent.title}` }] : []),
  ];

  return (
    <PageDetailView
      page={{
        id: page.id,
        code: page.code,
        title: page.title,
        level: page.level,
        status: page.status,
        isCustom: page.isCustom,
        stagingUrl: page.stagingUrl,
        liveUrl: page.liveUrl,
        oldUrl: page.oldUrl,
        notes: page.notes,
        version: page.updatedAt.toISOString(),
        children: page.children,
      }}
      breadcrumb={breadcrumb}
      stages={stageCards}
      activity={page.activity.map((a) => ({
        id: a.id,
        action: a.action,
        comment: a.comment,
        user: a.user?.name ?? "System",
        stage: a.stage?.name ?? null,
        at: a.createdAt.toISOString(),
      }))}
      role={actor.role}
      canDelete={actor.canManageContent}
    />
  );
}
