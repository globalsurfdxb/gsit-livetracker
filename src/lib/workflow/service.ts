/**
 * Workflow service — the only code that changes workflow state.
 *
 * Every public function runs in one database transaction that:
 *   1. locks the page row (SELECT … FOR UPDATE) so concurrent actions on a page are serialised,
 *   2. checks permissions and the optimistic-concurrency version (rule 10),
 *   3. validates the action with the pure rules in ./rules.ts,
 *   4. writes the change and its ActivityLog entry,
 *   5. re-normalises stored stage statuses and the derived page status.
 */
import { Prisma, type ActivityAction, type StageStatus as DbStageStatus } from "@prisma/client";
import { prisma, type Tx } from "@/lib/db";
import { conflict, forbidden, notFound } from "@/lib/errors";
import {
  assertCanApprove,
  assertCanCheck,
  assertCanRequestChanges,
  assertCanResolveChanges,
  findGaps,
  normalize,
  pageStatus,
  planReopen,
  planSendBack,
  type ResetPlan,
  type StageDef,
  type StateMap,
  waitingStageIds,
  WorkflowError,
} from "./rules";

export interface WorkflowActor {
  id: string;
  role: "ADMIN" | "MEMBER" | "VIEWER";
  stageIds: string[];
  /** May delete pages (admins, and members given the permission) */
  canManageContent?: boolean;
}

const TX_OPTIONS = { timeout: 30_000, maxWait: 10_000 } as const;

// ───────────────────────────── loading & recomputation ─────────────────────────────

export async function loadStageDefs(tx: Tx): Promise<StageDef[]> {
  return tx.stage.findMany({
    select: { id: true, key: true, name: true, order: true, isOptional: true, isActive: true },
    orderBy: { order: "asc" },
  });
}

interface LoadedState {
  /** pageId → (stageId → state) */
  states: Map<string, StateMap>;
  /** pageId → (stageId → PageStage id) */
  rowIds: Map<string, Map<string, string>>;
}

/** Load stage state for many pages with a constant number of queries. */
async function loadStates(tx: Tx, stages: StageDef[], pageIds: string[]): Promise<LoadedState> {
  const [rows, itemCounts, checkCounts] = await Promise.all([
    tx.pageStage.findMany({
      where: { pageId: { in: pageIds } },
      select: { id: true, pageId: true, stageId: true, status: true },
    }),
    tx.checklistItem.groupBy({ by: ["stageId"], where: { isActive: true }, _count: { _all: true } }),
    tx.pageStageCheck.groupBy({
      by: ["pageStageId"],
      where: { checked: true, checklistItem: { isActive: true }, pageStage: { pageId: { in: pageIds } } },
      _count: { _all: true },
    }),
  ]);
  const items = new Map(itemCounts.map((r) => [r.stageId, r._count._all]));
  const checks = new Map(checkCounts.map((r) => [r.pageStageId, r._count._all]));
  const states = new Map<string, StateMap>();
  const rowIds = new Map<string, Map<string, string>>();
  for (const id of pageIds) {
    states.set(id, new Map());
    rowIds.set(id, new Map());
  }
  for (const r of rows) {
    states.get(r.pageId)!.set(r.stageId, {
      stageId: r.stageId,
      status: r.status,
      checkedCount: checks.get(r.id) ?? 0,
      itemCount: items.get(r.stageId) ?? 0,
    });
    rowIds.get(r.pageId)!.set(r.stageId, r.id);
  }
  // Stages without a row yet behave as LOCKED with nothing ticked.
  for (const id of pageIds) {
    const st = states.get(id)!;
    for (const s of stages) {
      if (!st.has(s.id)) st.set(s.id, { stageId: s.id, status: "LOCKED", checkedCount: 0, itemCount: items.get(s.id) ?? 0 });
    }
  }
  return { states, rowIds };
}

/** Make sure every page has a PageStage row for every stage. */
async function ensureRows(tx: Tx, pageIds: string[], stages: StageDef[]) {
  if (!pageIds.length || !stages.length) return;
  await tx.pageStage.createMany({
    data: pageIds.flatMap((pageId) => stages.map((s) => ({ pageId, stageId: s.id, status: "LOCKED" as const }))),
    skipDuplicates: true,
  });
}

/**
 * Re-normalise stored statuses for the given pages (all pages when omitted) and store the derived
 * page status/current stage. Uses a constant number of queries regardless of page count.
 */
export async function recompute(tx: Tx, pageIds?: string[], stagesIn?: StageDef[]) {
  const stages = stagesIn ?? (await loadStageDefs(tx));
  const ids = pageIds ?? (await tx.page.findMany({ select: { id: true } })).map((p) => p.id);
  if (!ids.length) return;
  await ensureRows(tx, ids, stages);
  const { states, rowIds } = await loadStates(tx, stages, ids);

  const byStatus = new Map<DbStageStatus, string[]>();
  const pageRows: Prisma.Sql[] = [];
  for (const id of ids) {
    const state = states.get(id)!;
    for (const [stageId, desired] of normalize(stages, state)) {
      if (state.get(stageId)!.status !== desired) {
        const rowId = rowIds.get(id)!.get(stageId);
        if (rowId) byStatus.set(desired, [...(byStatus.get(desired) ?? []), rowId]);
        state.get(stageId)!.status = desired;
      }
    }
    const ps = pageStatus(stages, state);
    pageRows.push(Prisma.sql`(${id}::text, ${ps.status}::text, ${ps.currentStageId}::text)`);
  }
  for (const [status, rowIdsToSet] of byStatus) {
    await tx.pageStage.updateMany({ where: { id: { in: rowIdsToSet } }, data: { status } });
  }
  // Raw update on purpose: the derived status must not bump Page.updatedAt (the links form version).
  await tx.$executeRaw`
    UPDATE "Page" AS p
       SET "status" = v.status::"PageStatus", "currentStageId" = v.cs
      FROM (VALUES ${Prisma.join(pageRows)}) AS v(id, status, cs)
     WHERE p.id = v.id
       AND (p."status" IS DISTINCT FROM v.status::"PageStatus" OR p."currentStageId" IS DISTINCT FROM v.cs)`;
}

// ───────────────────────────── helpers ─────────────────────────────

async function lockPage(tx: Tx, pageId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Page" WHERE id = ${pageId} FOR UPDATE`;
  if (!rows.length) throw notFound("Page not found");
}

async function context(tx: Tx, pageId: string, stageKey: string) {
  await lockPage(tx, pageId);
  const stages = await loadStageDefs(tx);
  const stage = stages.find((s) => s.key === stageKey);
  if (!stage) throw notFound(`Stage "${stageKey}" not found`);
  await ensureRows(tx, [pageId], stages);
  const { states } = await loadStates(tx, stages, [pageId]);
  const row = await tx.pageStage.findUniqueOrThrow({ where: { pageId_stageId: { pageId, stageId: stage.id } } });
  return { stages, stage, state: states.get(pageId)!, row };
}

function assertMayAct(actor: WorkflowActor, stageId: string, stageName: string) {
  if (actor.role === "VIEWER") throw forbidden("Viewers have read-only access");
  if (actor.role !== "ADMIN" && !actor.stageIds.includes(stageId)) {
    throw forbidden(`You are not assigned to the ${stageName} stage`);
  }
}

/** Both page URLs (staging and old) must be filled in before anyone works on a stage. */
async function assertLinksReady(tx: Tx, pageId: string) {
  const page = await tx.page.findUniqueOrThrow({ where: { id: pageId }, select: { stagingUrl: true, oldUrl: true } });
  const missing = [!page.stagingUrl?.trim() && "Staging URL", !page.oldUrl?.trim() && "Old URL"].filter(Boolean);
  if (missing.length) throw new WorkflowError(`Add the ${missing.join(" and ")} to this page first`, "LINKS_REQUIRED");
}

/** Rule 10: the caller passes the PageStage.updatedAt it last saw. */
function assertVersion(current: Date, version: string | undefined | null) {
  if (version && new Date(version).getTime() !== current.getTime()) throw conflict();
}

async function log(
  tx: Tx,
  data: { pageId: string | null; stageId?: string | null; userId: string | null; action: ActivityAction; comment?: string | null },
) {
  await tx.activityLog.create({ data: { ...data, stageId: data.stageId ?? null, comment: data.comment ?? null } });
}

// ───────────────────────────── notifications ─────────────────────────────

interface NotifyEvent {
  /** Stage the action was taken on, with what happened there (shown to that stage's people and admins). */
  stage?: { id: string; name: string; verb: "requested changes on" };
  comment?: string | null;
  /** For send back / reopen: the newly opened stage's alert says who did it and why. */
  reason?: "sent back" | "reopened";
}

/**
 * Compare the page before and after an action and alert the people who now have something to do:
 * owners of stages that just opened, a stage's people and admins on a change request, and admins when
 * the page becomes ready to go live. The person who acted is never alerted about their own action.
 */
async function notifyAfter(tx: Tx, actor: WorkflowActor, pageId: string, stages: StageDef[], before: StateMap, event: NotifyEvent = {}) {
  const { states } = await loadStates(tx, stages, [pageId]);
  const after = states.get(pageId)!;
  const wasWaiting = new Set(waitingStageIds(stages, before));
  const opened = waitingStageIds(stages, after).filter((id) => !wasWaiting.has(id));
  const becameLive = pageStatus(stages, before).status !== "LIVE_READY" && pageStatus(stages, after).status === "LIVE_READY";
  if (!opened.length && !event.stage && !becameLive) return;

  const [page, me, assignees, admins] = await Promise.all([
    tx.page.findUniqueOrThrow({ where: { id: pageId }, select: { code: true, title: true } }),
    tx.user.findUnique({ where: { id: actor.id }, select: { name: true } }),
    tx.stageAssignee.findMany({
      where: { stageId: { in: [...opened, ...(event.stage ? [event.stage.id] : [])] }, user: { active: true } },
      select: { stageId: true, userId: true },
    }),
    tx.user.findMany({ where: { role: "ADMIN", active: true }, select: { id: true } }),
  ]);
  const who = me?.name ?? "Someone";
  const label = `${page.code} ${page.title}`;
  const comment = event.comment?.trim() || null;
  const peopleOf = (stageId: string) => assignees.filter((a) => a.stageId === stageId).map((a) => a.userId);

  const rows = new Map<string, { title: string; body: string | null }>();
  const add = (userIds: string[], title: string, body: string | null) => {
    for (const userId of userIds) if (userId !== actor.id && !rows.has(userId)) rows.set(userId, { title, body });
  };
  if (event.stage) add([...peopleOf(event.stage.id), ...admins.map((a) => a.id)], `${who} ${event.stage.verb} ${label} at ${event.stage.name}`, comment);
  for (const id of opened) {
    const name = stages.find((s) => s.id === id)?.name ?? "your stage";
    const title =
      event.reason === "sent back" ? `${who} sent ${label} back to ${name}`
      : event.reason === "reopened" ? `${who} reopened ${label} at ${name}`
      : `${label} is ready for ${name}`;
    add(peopleOf(id), title, event.reason ? comment : null);
  }
  if (becameLive) add(admins.map((a) => a.id), `${label} is ready to go live`, null);
  if (!rows.size) return;
  await tx.notification.createMany({ data: [...rows].map(([userId, n]) => ({ userId, pageId, ...n })) });
}

// ───────────────────────────── actions ─────────────────────────────

export async function setCheck(
  actor: WorkflowActor,
  input: { pageId: string; stageKey: string; itemId: string; checked: boolean },
) {
  return prisma.$transaction(async (tx) => {
    const { stages, stage, state, row } = await context(tx, input.pageId, input.stageKey);
    assertMayAct(actor, stage.id, stage.name);
    await assertLinksReady(tx, input.pageId);
    assertCanCheck(stage.key, stages, state);
    const item = await tx.checklistItem.findFirst({ where: { id: input.itemId, stageId: stage.id, isActive: true } });
    if (!item) throw notFound("Checklist item not found on this stage");

    const existing = await tx.pageStageCheck.findUnique({
      where: { pageStageId_checklistItemId: { pageStageId: row.id, checklistItemId: item.id } },
    });
    if ((existing?.checked ?? false) === input.checked) return { changed: false };

    await tx.pageStageCheck.upsert({
      where: { pageStageId_checklistItemId: { pageStageId: row.id, checklistItemId: item.id } },
      create: {
        pageStageId: row.id,
        checklistItemId: item.id,
        checked: input.checked,
        checkedById: input.checked ? actor.id : null,
        checkedAt: input.checked ? new Date() : null,
      },
      update: {
        checked: input.checked,
        checkedById: input.checked ? actor.id : null,
        checkedAt: input.checked ? new Date() : null,
      },
    });
    // Bump the stage version so an approval based on a stale checklist is rejected.
    await tx.pageStage.update({ where: { id: row.id }, data: { updatedAt: new Date() } });
    await log(tx, {
      pageId: input.pageId,
      stageId: stage.id,
      userId: actor.id,
      action: input.checked ? "CHECK" : "UNCHECK",
      comment: item.text,
    });
    await recompute(tx, [input.pageId], stages);
    return { changed: true };
  }, TX_OPTIONS);
}

export async function approveStage(
  actor: WorkflowActor,
  input: { pageId: string; stageKey: string; comment?: string | null; version?: string | null },
) {
  return prisma.$transaction(async (tx) => {
    const { stages, stage, state, row } = await context(tx, input.pageId, input.stageKey);
    assertMayAct(actor, stage.id, stage.name);
    await assertLinksReady(tx, input.pageId);
    assertVersion(row.updatedAt, input.version);
    assertCanApprove(stage.key, stages, state);
    const comment = input.comment?.trim() || null;
    await tx.pageStage.update({
      where: { id: row.id },
      data: { status: "APPROVED", approvedById: actor.id, approvedAt: new Date(), lastComment: comment ?? row.lastComment },
    });
    await log(tx, { pageId: input.pageId, stageId: stage.id, userId: actor.id, action: "APPROVE", comment });
    await recompute(tx, [input.pageId], stages);
    await notifyAfter(tx, actor, input.pageId, stages, state);
  }, TX_OPTIONS);
}

export async function requestChanges(
  actor: WorkflowActor,
  input: { pageId: string; stageKey: string; comment: string; version?: string | null },
) {
  return prisma.$transaction(async (tx) => {
    const { stages, stage, state, row } = await context(tx, input.pageId, input.stageKey);
    assertMayAct(actor, stage.id, stage.name);
    await assertLinksReady(tx, input.pageId);
    assertVersion(row.updatedAt, input.version);
    const { comment } = assertCanRequestChanges(stage.key, stages, state, input.comment);
    await tx.pageStage.update({ where: { id: row.id }, data: { status: "CHANGES_REQUESTED", lastComment: comment } });
    await log(tx, { pageId: input.pageId, stageId: stage.id, userId: actor.id, action: "REQUEST_CHANGES", comment });
    await recompute(tx, [input.pageId], stages);
    await notifyAfter(tx, actor, input.pageId, stages, state, {
      stage: { id: stage.id, name: stage.name, verb: "requested changes on" },
      comment,
    });
  }, TX_OPTIONS);
}

/**
 * The requested changes have been made: CHANGES_REQUESTED → back to review (PENDING / IN_REVIEW by ticks,
 * via normalisation). Ticks are kept; the stage must still be approved. Comment optional.
 */
export async function resolveChanges(
  actor: WorkflowActor,
  input: { pageId: string; stageKey: string; comment?: string | null; version?: string | null },
) {
  return prisma.$transaction(async (tx) => {
    const { stages, stage, state, row } = await context(tx, input.pageId, input.stageKey);
    assertMayAct(actor, stage.id, stage.name);
    await assertLinksReady(tx, input.pageId);
    assertVersion(row.updatedAt, input.version);
    assertCanResolveChanges(stage.key, stages, state);
    const comment = input.comment?.trim() || null;
    await tx.pageStage.update({ where: { id: row.id }, data: { status: "PENDING", lastComment: comment } });
    await log(tx, { pageId: input.pageId, stageId: stage.id, userId: actor.id, action: "RESOLVE_CHANGES", comment });
    await recompute(tx, [input.pageId], stages);
  }, TX_OPTIONS);
}

async function applyPlan(tx: Tx, pageId: string, plan: ResetPlan) {
  const rows = await tx.pageStage.findMany({
    where: { pageId, stageId: { in: [plan.target.id, ...plan.resetStageIds] } },
    select: { id: true, stageId: true },
  });
  const rowOf = new Map(rows.map((r) => [r.stageId, r.id]));
  const targetRow = rowOf.get(plan.target.id)!;
  const resetRows = plan.resetStageIds.map((id) => rowOf.get(id)!).filter(Boolean);

  await tx.pageStage.update({
    where: { id: targetRow },
    data: { status: plan.targetStatus, lastComment: plan.comment, approvedById: null, approvedAt: null },
  });
  if (resetRows.length) {
    await tx.pageStage.updateMany({
      where: { id: { in: resetRows } },
      data: { status: "PENDING", lastComment: null, approvedById: null, approvedAt: null },
    });
  }
  const clear = [...(plan.clearTargetChecks ? [targetRow] : []), ...resetRows];
  if (clear.length) await tx.pageStageCheck.deleteMany({ where: { pageStageId: { in: clear } } });
}

/** Rule 6: send back from `stageKey` to `toStageKey`, all in one transaction. */
export async function sendBack(
  actor: WorkflowActor,
  input: { pageId: string; stageKey: string; toStageKey: string; comment: string; version?: string | null },
) {
  return prisma.$transaction(async (tx) => {
    const { stages, stage, state, row } = await context(tx, input.pageId, input.stageKey);
    assertMayAct(actor, stage.id, stage.name);
    await assertLinksReady(tx, input.pageId);
    assertVersion(row.updatedAt, input.version);
    const plan = planSendBack(stage.key, input.toStageKey, stages, state, input.comment);
    await applyPlan(tx, input.pageId, plan);
    await log(tx, {
      pageId: input.pageId,
      stageId: stage.id,
      userId: actor.id,
      action: "SEND_BACK",
      comment: `Sent back to ${plan.target.name}: ${plan.comment}`,
    });
    await recompute(tx, [input.pageId], stages);
    await notifyAfter(tx, actor, input.pageId, stages, state, { reason: "sent back", comment: plan.comment });
  }, TX_OPTIONS);
}

/** Admin only: reopen an approved stage. */
export async function reopenStage(
  actor: WorkflowActor,
  input: { pageId: string; stageKey: string; comment: string },
) {
  if (actor.role !== "ADMIN") throw forbidden("Only admins can reopen an approved stage");
  return prisma.$transaction(async (tx) => {
    const { stages, stage, state } = await context(tx, input.pageId, input.stageKey);
    const plan = planReopen(stage.key, stages, state, input.comment);
    await applyPlan(tx, input.pageId, plan);
    await log(tx, { pageId: input.pageId, stageId: stage.id, userId: actor.id, action: "REOPEN", comment: plan.comment });
    await recompute(tx, [input.pageId], stages);
    await notifyAfter(tx, actor, input.pageId, stages, state, { reason: "reopened", comment: plan.comment });
  }, TX_OPTIONS);
}

// ───────────────────────────── comments (admin) ─────────────────────────────

/** Actions whose comment is text a person typed (other entries carry generated descriptions). */
const USER_COMMENT_ACTIONS: ActivityAction[] = ["APPROVE", "REQUEST_CHANGES", "RESOLVE_CHANGES", "SEND_BACK", "REOPEN"];
const SENT_BACK_PREFIX = /^Sent back to [^:]+: /;

/**
 * Admin only: remove the text of a comment. The activity entry itself (who did what, when) stays, so the
 * audit trail and the workflow state are untouched. A stage's "Latest comment" holding the same text is
 * cleared too. Raw SQL leaves PageStage.updatedAt alone, so nobody's in-flight approval gets a 409.
 */
export async function deleteActivityComment(actor: WorkflowActor, activityId: string) {
  if (actor.role !== "ADMIN") throw forbidden("Only admins can delete comments");
  return prisma.$transaction(async (tx) => {
    const entry = await tx.activityLog.findUnique({ where: { id: activityId } });
    if (!entry?.pageId || !entry.comment || !USER_COMMENT_ACTIONS.includes(entry.action)) throw notFound("Comment not found");
    await lockPage(tx, entry.pageId);
    await tx.activityLog.update({ where: { id: entry.id }, data: { comment: null } });
    const texts = [...new Set([entry.comment, entry.comment.replace(SENT_BACK_PREFIX, "")])];
    await tx.$executeRaw`UPDATE "PageStage" SET "lastComment" = NULL
      WHERE "pageId" = ${entry.pageId} AND "lastComment" = ANY(${texts}::text[])`;
  }, TX_OPTIONS);
}

/** Admin only: clear a stage's "Latest comment" and the matching comment text in the activity timeline. */
export async function deleteStageComment(actor: WorkflowActor, input: { pageId: string; stageKey: string }) {
  if (actor.role !== "ADMIN") throw forbidden("Only admins can delete comments");
  return prisma.$transaction(async (tx) => {
    await lockPage(tx, input.pageId);
    const row = await tx.pageStage.findFirst({
      where: { pageId: input.pageId, stage: { key: input.stageKey } },
      select: { id: true, lastComment: true },
    });
    if (!row?.lastComment) throw notFound("Comment not found");
    const text = row.lastComment;
    await tx.$executeRaw`UPDATE "PageStage" SET "lastComment" = NULL WHERE id = ${row.id}`;
    const entries = await tx.activityLog.findMany({
      where: { pageId: input.pageId, action: { in: USER_COMMENT_ACTIONS }, comment: { not: null } },
      select: { id: true, comment: true },
    });
    const ids = entries.filter((e) => e.comment === text || e.comment!.replace(SENT_BACK_PREFIX, "") === text).map((e) => e.id);
    if (ids.length) await tx.activityLog.updateMany({ where: { id: { in: ids } }, data: { comment: null } });
  }, TX_OPTIONS);
}

// ───────────────────────────── structural changes (rule 9) ─────────────────────────────

/**
 * Run a stage/checklist configuration change and reconcile every page in the same transaction.
 * Gaps (an unapproved mandatory stage sitting before progress a page already made) are either left
 * open (`requireForExisting`) or auto-approved with a system ActivityLog entry.
 */
export async function withStageReconcile<T>(
  options: { requireForExisting: boolean },
  change: (tx: Tx) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    const liveBefore = new Set(
      (await tx.page.findMany({ where: { status: "LIVE_READY" }, select: { id: true } })).map((p) => p.id),
    );
    // Gaps that already exist were left open on purpose by an earlier "require for existing pages"
    // decision; only gaps created by THIS change are candidates for auto-approval.
    const gapsBefore = new Set<string>();
    if (!options.requireForExisting) {
      const stagesBefore = await loadStageDefs(tx);
      const idsBefore = (await tx.page.findMany({ select: { id: true } })).map((p) => p.id);
      if (idsBefore.length) {
        const { states } = await loadStates(tx, stagesBefore, idsBefore);
        for (const pageId of idsBefore) {
          for (const stageId of findGaps(stagesBefore, states.get(pageId)!, false)) gapsBefore.add(`${pageId}:${stageId}`);
        }
      }
    }
    const result = await change(tx);
    const stages = await loadStageDefs(tx);
    const pageIds = (await tx.page.findMany({ select: { id: true } })).map((p) => p.id);
    await ensureRows(tx, pageIds, stages);

    if (!options.requireForExisting && pageIds.length) {
      const { states, rowIds } = await loadStates(tx, stages, pageIds);
      const now = new Date();
      const toApprove: string[] = [];
      const logs: Prisma.ActivityLogCreateManyInput[] = [];
      for (const pageId of pageIds) {
        for (const stageId of findGaps(stages, states.get(pageId)!, liveBefore.has(pageId))) {
          if (gapsBefore.has(`${pageId}:${stageId}`)) continue;
          toApprove.push(rowIds.get(pageId)!.get(stageId)!);
          logs.push({
            pageId,
            stageId,
            userId: null,
            action: "APPROVE",
            comment: "System: auto-approved — stage was added or moved after this page had passed it",
          });
        }
      }
      if (toApprove.length) {
        await tx.pageStage.updateMany({
          where: { id: { in: toApprove } },
          data: { status: "APPROVED", approvedAt: now, approvedById: null, lastComment: "Auto-approved by system" },
        });
        await tx.activityLog.createMany({ data: logs });
      }
    }
    await recompute(tx, pageIds, stages);
    return result;
  }, { timeout: 120_000, maxWait: 10_000 });
}

/** Non-structural config change (checklist items, names, assignees): re-normalise every page. */
export async function withRecompute<T>(change: (tx: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    const result = await change(tx);
    await recompute(tx);
    return result;
  }, { timeout: 120_000, maxWait: 10_000 });
}

// ───────────────────────────── pages ─────────────────────────────

export async function updatePageLinks(
  actor: WorkflowActor,
  input: {
    pageId: string;
    version?: string | null;
    stagingUrl?: string | null;
    liveUrl?: string | null;
    oldUrl?: string | null;
    notes?: string | null;
  },
) {
  if (actor.role === "VIEWER") throw forbidden("Viewers have read-only access");
  return prisma.$transaction(async (tx) => {
    await lockPage(tx, input.pageId);
    const page = await tx.page.findUniqueOrThrow({ where: { id: input.pageId } });
    assertVersion(page.updatedAt, input.version);
    const fields = ["stagingUrl", "liveUrl", "oldUrl", "notes"] as const;
    const data: Record<string, string | null> = {};
    const changes: string[] = [];
    for (const f of fields) {
      if (input[f] === undefined) continue;
      const v = input[f]?.trim() || null;
      if (v !== page[f]) {
        data[f] = v;
        changes.push(`${f}: ${v ?? "(cleared)"}`);
      }
    }
    if (!changes.length) return page;
    const updated = await tx.page.update({ where: { id: page.id }, data });
    await log(tx, { pageId: page.id, userId: actor.id, action: "LINK_UPDATE", comment: changes.join("\n") });
    return updated;
  }, TX_OPTIONS);
}

export async function createCustomPage(
  actor: WorkflowActor,
  input: { title: string; parentId?: string | null; categoryId: string; sectionId?: string | null },
) {
  // Any admin or member may add pages; viewers are read-only.
  if (actor.role === "VIEWER") throw forbidden("Viewers have read-only access");
  return prisma.$transaction(async (tx) => {
    const parent = input.parentId ? await tx.page.findUnique({ where: { id: input.parentId } }) : null;
    if (input.parentId && !parent) throw notFound("Parent page not found");
    if (parent && parent.level >= 3) throw forbidden("Pages can be nested at most three levels deep");
    const categoryId = parent?.categoryId ?? input.categoryId;
    const sectionId = parent ? parent.sectionId : (input.sectionId ?? null);
    if (sectionId) {
      const section = await tx.section.findUnique({ where: { id: sectionId } });
      if (!section || section.categoryId !== categoryId) throw notFound("Section does not belong to the category");
    }
    // Custom pages use a "C" segment so they never collide with codes from the Excel import.
    const prefix = parent ? `${parent.code}.C` : "C";
    const siblings = await tx.page.findMany({ where: { code: { startsWith: prefix } }, select: { code: true } });
    const next =
      Math.max(
        0,
        ...siblings
          .map((s) => s.code.slice(prefix.length))
          .filter((rest) => /^\d+$/.test(rest))
          .map(Number),
      ) + 1;
    const maxSort = await tx.page.aggregate({ _max: { sortOrder: true } });
    const page = await tx.page.create({
      data: {
        code: `${prefix}${next}`,
        title: input.title.trim(),
        level: parent ? parent.level + 1 : 1,
        parentId: parent?.id ?? null,
        categoryId,
        sectionId,
        isCustom: true,
        sortOrder: parent ? parent.sortOrder : (maxSort._max.sortOrder ?? 0) + 1,
      },
    });
    await log(tx, { pageId: page.id, userId: actor.id, action: "PAGE_CREATE", comment: `Created custom page ${page.code} ${page.title}` });
    await recompute(tx, [page.id]);
    return page;
  }, TX_OPTIONS);
}

/** Delete a page with its progress, history links and alerts. Admins and members with the permission. */
export async function deletePage(actor: WorkflowActor, pageId: string) {
  if (actor.role !== "ADMIN" && !(actor.role === "MEMBER" && actor.canManageContent)) {
    throw forbidden("You don't have permission to delete pages");
  }
  return prisma.$transaction(async (tx) => {
    await lockPage(tx, pageId);
    const page = await tx.page.findUniqueOrThrow({ where: { id: pageId }, include: { _count: { select: { children: true } } } });
    if (page._count.children) throw forbidden("Delete the sub pages first");
    await log(tx, { pageId: null, userId: actor.id, action: "PAGE_DELETE", comment: `Deleted page ${page.code} ${page.title}` });
    await tx.page.delete({ where: { id: pageId } });
  }, TX_OPTIONS);
}
