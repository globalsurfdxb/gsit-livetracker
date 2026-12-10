/**
 * Workflow rules — pure functions, no database access.
 *
 * Every state change in the tracker goes through these rules (see ./service.ts for the
 * transactional wrapper). Keeping them pure makes rules 1–7 and 9 straightforward to unit-test.
 *
 * Stored vs. effective status:
 *   The database stores one StageStatus per (page, stage). After every mutation the service calls
 *   `normalize()` so that stored values always equal the effective ones:
 *   - APPROVED is never changed by normalisation;
 *   - a stage that is not actionable is LOCKED;
 *   - an actionable stage is PENDING (nothing ticked), IN_REVIEW (something ticked) or
 *     CHANGES_REQUESTED (until it is approved).
 */

export type StageStatus = "LOCKED" | "PENDING" | "IN_REVIEW" | "CHANGES_REQUESTED" | "APPROVED";
export type PageStatus = "NOT_STARTED" | "IN_PROGRESS" | "CHANGES_REQUESTED" | "LIVE_READY";

export interface StageDef {
  id: string;
  key: string;
  name: string;
  order: number;
  isOptional: boolean;
  isActive: boolean;
}

export interface StageState {
  stageId: string;
  status: StageStatus;
  /** Number of ACTIVE checklist items ticked on this page-stage */
  checkedCount: number;
  /** Number of ACTIVE checklist items defined for the stage */
  itemCount: number;
}

export type StateMap = Map<string, StageState>;

export class WorkflowError extends Error {
  constructor(
    message: string,
    public readonly code: "NOT_ACTIONABLE" | "CHECKLIST_INCOMPLETE" | "INVALID_TARGET" | "COMMENT_REQUIRED" | "NOT_APPROVED" | "LINKS_REQUIRED",
  ) {
    super(message);
    this.name = "WorkflowError";
  }
}

const OPEN: StageStatus[] = ["PENDING", "IN_REVIEW", "CHANGES_REQUESTED"];

export function activeStages(stages: StageDef[]): StageDef[] {
  return stages.filter((s) => s.isActive).sort((a, b) => a.order - b.order);
}

function statusOf(state: StateMap, stageId: string): StageStatus {
  return state.get(stageId)?.status ?? "LOCKED";
}

/** Rule 1: the first active MANDATORY stage (by order) that is not APPROVED; null when live-ready. */
export function currentStage(stages: StageDef[], state: StateMap): StageDef | null {
  return activeStages(stages).find((s) => !s.isOptional && statusOf(state, s.id) !== "APPROVED") ?? null;
}

/**
 * Rules 2 & 3.
 * - Mandatory stage: actionable only when it is the current stage.
 * - Optional stage: actionable once every active mandatory stage ordered before it is approved
 *   (stays actionable after that, including when the page is already live-ready).
 */
export function isActionable(stage: StageDef, stages: StageDef[], state: StateMap): boolean {
  if (!stage.isActive) return false;
  if (!stage.isOptional) return currentStage(stages, state)?.id === stage.id;
  return activeStages(stages)
    .filter((s) => !s.isOptional && s.order < stage.order)
    .every((s) => statusOf(state, s.id) === "APPROVED");
}

/** Effective status for one stage given the current stored state. */
export function effectiveStatus(stage: StageDef, stages: StageDef[], state: StateMap): StageStatus {
  const st = state.get(stage.id);
  const stored = st?.status ?? "LOCKED";
  if (stored === "APPROVED") return "APPROVED";
  if (!isActionable(stage, stages, state)) return "LOCKED";
  if (stored === "CHANGES_REQUESTED") return "CHANGES_REQUESTED";
  return (st?.checkedCount ?? 0) > 0 ? "IN_REVIEW" : "PENDING";
}

/** Desired stored status for every active stage. Inactive stages are left untouched. */
export function normalize(stages: StageDef[], state: StateMap): Map<string, StageStatus> {
  const out = new Map<string, StageStatus>();
  for (const s of activeStages(stages)) out.set(s.id, effectiveStatus(s, stages, state));
  return out;
}

/** Rule 7: overall page status. */
export function pageStatus(stages: StageDef[], state: StateMap): { status: PageStatus; currentStageId: string | null } {
  const current = currentStage(stages, state);
  if (!current) return { status: "LIVE_READY", currentStageId: null };
  const eff = effectiveStatus(current, stages, state);
  if (eff === "CHANGES_REQUESTED") return { status: "CHANGES_REQUESTED", currentStageId: current.id };
  const firstMandatory = activeStages(stages).find((s) => !s.isOptional);
  const nothingChecked = (state.get(current.id)?.checkedCount ?? 0) === 0;
  if (firstMandatory?.id === current.id && nothingChecked) return { status: "NOT_STARTED", currentStageId: current.id };
  return { status: "IN_PROGRESS", currentStageId: current.id };
}

/** Stage keys whose work is open right now (what the "waiting at stage" filter and queues use). */
export function waitingStageIds(stages: StageDef[], state: StateMap): string[] {
  return activeStages(stages)
    .filter((s) => OPEN.includes(effectiveStatus(s, stages, state)))
    .map((s) => s.id);
}

function findStage(stages: StageDef[], key: string): StageDef {
  const s = stages.find((x) => x.key === key && x.isActive);
  if (!s) throw new WorkflowError(`Unknown or inactive stage "${key}"`, "INVALID_TARGET");
  return s;
}

function assertActionable(stage: StageDef, stages: StageDef[], state: StateMap) {
  if (statusOf(state, stage.id) === "APPROVED") {
    throw new WorkflowError(`${stage.name} is already approved`, "NOT_ACTIONABLE");
  }
  if (!isActionable(stage, stages, state)) {
    throw new WorkflowError(`${stage.name} is not open for this page yet`, "NOT_ACTIONABLE");
  }
}

function requireComment(comment: string | undefined | null): string {
  const c = (comment ?? "").trim();
  if (!c) throw new WorkflowError("A comment is required", "COMMENT_REQUIRED");
  return c;
}

/** Ticking/unticking a checklist item is allowed only on an actionable, not-yet-approved stage. */
export function assertCanCheck(stageKey: string, stages: StageDef[], state: StateMap): StageDef {
  const stage = findStage(stages, stageKey);
  assertActionable(stage, stages, state);
  return stage;
}

/** Rule 4: approval requires every active checklist item to be ticked. */
export function assertCanApprove(stageKey: string, stages: StageDef[], state: StateMap): StageDef {
  const stage = findStage(stages, stageKey);
  assertActionable(stage, stages, state);
  const st = state.get(stage.id);
  const items = st?.itemCount ?? 0;
  const checked = st?.checkedCount ?? 0;
  if (checked < items) {
    throw new WorkflowError(
      `All ${items} checklist items must be ticked before approving ${stage.name} (${checked} ticked)`,
      "CHECKLIST_INCOMPLETE",
    );
  }
  return stage;
}

/** Rule 5 */
export function assertCanRequestChanges(stageKey: string, stages: StageDef[], state: StateMap, comment?: string | null) {
  const stage = findStage(stages, stageKey);
  assertActionable(stage, stages, state);
  return { stage, comment: requireComment(comment) };
}

/** Mark requested changes as done: the stage goes back to review and must still be approved. */
export function assertCanResolveChanges(stageKey: string, stages: StageDef[], state: StateMap): StageDef {
  const stage = findStage(stages, stageKey);
  assertActionable(stage, stages, state);
  if (statusOf(state, stage.id) !== "CHANGES_REQUESTED") {
    throw new WorkflowError(`${stage.name} has no open change request`, "NOT_ACTIONABLE");
  }
  return stage;
}

/** Valid "send back" targets from a stage: earlier active mandatory stages. */
export function sendBackTargets(stageKey: string, stages: StageDef[]): StageDef[] {
  const from = stages.find((s) => s.key === stageKey);
  if (!from) return [];
  return activeStages(stages).filter((s) => !s.isOptional && s.order < from.order);
}

export interface ResetPlan {
  /** Stage that receives the work (send back target / reopened stage) */
  target: StageDef;
  /** New stored status of the target */
  targetStatus: StageStatus;
  /** Whether the target's ticks are cleared */
  clearTargetChecks: boolean;
  /** Later stages reset to PENDING with ticks cleared (normalisation then shows them LOCKED) */
  resetStageIds: string[];
  comment: string;
}

/**
 * Rule 6: send back from stage N to an earlier stage K.
 * K → CHANGES_REQUESTED with ticks cleared; K+1 … N → PENDING with ticks cleared.
 * Any stage after N that is already approved (e.g. an optional stage) is reset as well, so the
 * chain can never hold an approval that sits after the page's new current stage.
 */
export function planSendBack(
  fromKey: string,
  toKey: string,
  stages: StageDef[],
  state: StateMap,
  comment?: string | null,
): ResetPlan {
  const from = findStage(stages, fromKey);
  assertActionable(from, stages, state);
  const to = findStage(stages, toKey);
  if (to.isOptional || to.order >= from.order) {
    throw new WorkflowError(`Cannot send back from ${from.name} to ${to.name}`, "INVALID_TARGET");
  }
  const c = requireComment(comment);
  const resetStageIds = activeStages(stages)
    .filter((s) => s.order > to.order)
    .filter((s) => s.order <= from.order || statusOf(state, s.id) === "APPROVED" || (state.get(s.id)?.checkedCount ?? 0) > 0)
    .map((s) => s.id);
  return { target: to, targetStatus: "CHANGES_REQUESTED", clearTargetChecks: true, resetStageIds, comment: c };
}

/**
 * Admin "reopen": put an approved stage back into review (ticks kept so the owner can adjust),
 * and reset every later stage that has progress. Comment required.
 */
export function planReopen(stageKey: string, stages: StageDef[], state: StateMap, comment?: string | null): ResetPlan {
  const stage = findStage(stages, stageKey);
  if (statusOf(state, stage.id) !== "APPROVED") {
    throw new WorkflowError(`${stage.name} is not approved, nothing to reopen`, "NOT_APPROVED");
  }
  const c = requireComment(comment);
  // Reopening an optional stage affects nothing else; reopening a mandatory one rewinds the chain.
  const resetStageIds = stage.isOptional
    ? []
    : activeStages(stages)
        .filter((s) => s.order > stage.order)
        .filter((s) => statusOf(state, s.id) !== "LOCKED" || (state.get(s.id)?.checkedCount ?? 0) > 0)
        .map((s) => s.id);
  return { target: stage, targetStatus: "IN_REVIEW", clearTargetChecks: false, resetStageIds, comment: c };
}

/** Apply a reset plan to an in-memory state (used by the service and by tests). */
export function applyResetPlan(plan: ResetPlan, state: StateMap): StateMap {
  const next: StateMap = new Map([...state].map(([k, v]) => [k, { ...v }]));
  const t = next.get(plan.target.id);
  if (t) {
    t.status = plan.targetStatus;
    if (plan.clearTargetChecks) t.checkedCount = 0;
  }
  for (const id of plan.resetStageIds) {
    const s = next.get(id);
    if (s) {
      s.status = "PENDING";
      s.checkedCount = 0;
    }
  }
  return next;
}

/**
 * Rule 9: after stages are added, reordered, re-activated or made mandatory, a page may have an
 * un-approved mandatory stage sitting before progress it has already made ("a gap").
 * A page's progress mark is the order of its furthest approved mandatory stage, or +∞ when the page
 * was live-ready before the change. Gaps are either left open (admin chose "require for existing
 * pages" — the gap becomes the current stage) or auto-approved by the system.
 *
 * @param wasLiveReady whether the page was LIVE_READY before the structural change
 * @returns ids of stages to auto-approve (empty when requireForExisting)
 */
export function findGaps(stages: StageDef[], state: StateMap, wasLiveReady: boolean): string[] {
  const mandatory = activeStages(stages).filter((s) => !s.isOptional);
  const approvedOrders = mandatory.filter((s) => statusOf(state, s.id) === "APPROVED").map((s) => s.order);
  const mark = wasLiveReady ? Number.POSITIVE_INFINITY : approvedOrders.length ? Math.max(...approvedOrders) : -Infinity;
  return mandatory.filter((s) => s.order < mark && statusOf(state, s.id) !== "APPROVED").map((s) => s.id);
}
