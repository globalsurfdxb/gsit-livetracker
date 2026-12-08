import { describe, expect, it } from "vitest";
import {
  applyResetPlan,
  assertCanApprove,
  assertCanCheck,
  assertCanRequestChanges,
  assertCanResolveChanges,
  currentStage,
  findGaps,
  isActionable,
  normalize,
  pageStatus,
  planReopen,
  planSendBack,
  sendBackTargets,
  waitingStageIds,
  WorkflowError,
  type StageDef,
  type StageState,
  type StageStatus,
  type StateMap,
} from "./rules";

const STAGES: StageDef[] = [
  { id: "s1", key: "mkt", name: "Marketing", order: 1, isOptional: false, isActive: true },
  { id: "s2", key: "seo", name: "SEO", order: 2, isOptional: false, isActive: true },
  { id: "s3", key: "tech", name: "Technical", order: 3, isOptional: false, isActive: true },
  { id: "s4", key: "qa", name: "QA", order: 4, isOptional: false, isActive: true },
  { id: "s5", key: "afsal", name: "Review", order: 5, isOptional: false, isActive: true },
  { id: "s6", key: "ads", name: "Ads", order: 6, isOptional: true, isActive: true },
  { id: "s7", key: "gm", name: "Final approval", order: 7, isOptional: false, isActive: true },
];
const ITEMS = 3;
const byKey = (k: string) => STAGES.find((s) => s.key === k)!;

/** Build a state: approved stages listed, plus optional overrides per stage key. */
function state(
  approved: string[] = [],
  overrides: Record<string, Partial<StageState>> = {},
  stages: StageDef[] = STAGES,
): StateMap {
  const m: StateMap = new Map();
  for (const s of stages) {
    m.set(s.id, {
      stageId: s.id,
      status: approved.includes(s.key) ? "APPROVED" : "LOCKED",
      checkedCount: approved.includes(s.key) ? ITEMS : 0,
      itemCount: ITEMS,
      ...overrides[s.key],
    });
  }
  // persist normalised statuses, as the service does after every write
  for (const [id, st] of normalize(stages, m)) m.get(id)!.status = st;
  return m;
}

/** Simulate an approve, returning the new normalised state. */
function approve(st: StateMap, key: string, stages: StageDef[] = STAGES): StateMap {
  const next: StateMap = new Map([...st].map(([k, v]) => [k, { ...v }]));
  const stage = assertCanApprove(key, stages, next);
  next.get(stage.id)!.status = "APPROVED";
  for (const [id, s] of normalize(stages, next)) next.get(id)!.status = s;
  return next;
}

const statuses = (st: StateMap): Record<string, StageStatus> =>
  Object.fromEntries(STAGES.map((s) => [s.key, st.get(s.id)!.status]));

describe("rule 1 — current stage", () => {
  it("is the first mandatory stage on a new page", () => {
    expect(currentStage(STAGES, state())?.key).toBe("mkt");
  });
  it("advances past approved stages", () => {
    expect(currentStage(STAGES, state(["mkt", "seo"]))?.key).toBe("tech");
  });
  it("skips the optional stage when choosing the current stage", () => {
    expect(currentStage(STAGES, state(["mkt", "seo", "tech", "qa", "afsal"]))?.key).toBe("gm");
  });
  it("is null when every mandatory stage is approved", () => {
    expect(currentStage(STAGES, state(["mkt", "seo", "tech", "qa", "afsal", "gm"]))).toBeNull();
  });
  it("ignores inactive stages", () => {
    const stages = STAGES.map((s) => (s.key === "mkt" ? { ...s, isActive: false } : s));
    expect(currentStage(stages, state([], {}, stages))?.key).toBe("seo");
  });
});

describe("rule 2 — only the current mandatory stage is actionable", () => {
  it("locks every later stage on a new page", () => {
    expect(statuses(state())).toEqual({
      mkt: "PENDING", seo: "LOCKED", tech: "LOCKED", qa: "LOCKED", afsal: "LOCKED", ads: "LOCKED", gm: "LOCKED",
    });
  });
  it("rejects actions on a locked stage", () => {
    expect(() => assertCanCheck("seo", STAGES, state())).toThrow(WorkflowError);
    expect(() => assertCanApprove("seo", STAGES, state())).toThrow(/not open/);
  });
  it("rejects actions on an approved stage", () => {
    expect(() => assertCanCheck("mkt", STAGES, state(["mkt"]))).toThrow(/already approved/);
  });
  it("opens the next mandatory stage after approval", () => {
    const s = approve(state([], { mkt: { checkedCount: ITEMS } }), "mkt");
    expect(statuses(s).mkt).toBe("APPROVED");
    expect(statuses(s).seo).toBe("PENDING");
    expect(statuses(s).tech).toBe("LOCKED");
  });
});

describe("rule 3 — optional stages never block", () => {
  const upToReview = ["mkt", "seo", "tech", "qa", "afsal"];
  it("is locked until every earlier mandatory stage is approved", () => {
    expect(isActionable(byKey("ads"), STAGES, state(["mkt", "seo", "tech", "qa"]))).toBe(false);
    expect(isActionable(byKey("ads"), STAGES, state(upToReview))).toBe(true);
  });
  it("is actionable alongside the final stage", () => {
    const s = state(upToReview);
    expect(statuses(s).ads).toBe("PENDING");
    expect(statuses(s).gm).toBe("PENDING");
  });
  it("skipping Ads still lets Final approval approve, and the page becomes live-ready", () => {
    const s = approve(state(upToReview, { gm: { checkedCount: ITEMS } }), "gm");
    expect(pageStatus(STAGES, s)).toEqual({ status: "LIVE_READY", currentStageId: null });
    expect(statuses(s).ads).toBe("PENDING"); // still open, but not required
  });
  it("can still be approved after the page is live-ready", () => {
    const live = state([...upToReview, "gm"], { ads: { checkedCount: ITEMS } });
    const s = approve(live, "ads");
    expect(statuses(s).ads).toBe("APPROVED");
    expect(pageStatus(STAGES, s).status).toBe("LIVE_READY");
  });
  it("changes requested on the optional stage does not change the page status", () => {
    const s = state(upToReview, { ads: { status: "CHANGES_REQUESTED" } });
    expect(pageStatus(STAGES, s).status).toBe("IN_PROGRESS");
  });
});

describe("rule 4 — approval requires a complete checklist", () => {
  it("rejects approval with unticked items", () => {
    expect(() => assertCanApprove("mkt", STAGES, state([], { mkt: { checkedCount: 2 } }))).toThrow(/All 3 checklist items/);
  });
  it("accepts approval when every item is ticked", () => {
    expect(assertCanApprove("mkt", STAGES, state([], { mkt: { checkedCount: 3 } })).key).toBe("mkt");
  });
  it("accepts approval of a stage with no active checklist items", () => {
    expect(assertCanApprove("mkt", STAGES, state([], { mkt: { itemCount: 0 } })).key).toBe("mkt");
  });
});

describe("rule 5 — request changes", () => {
  it("requires a comment", () => {
    expect(() => assertCanRequestChanges("mkt", STAGES, state(), "  ")).toThrow(/comment is required/);
  });
  it("keeps the page at this stage with status Changes requested", () => {
    const s = state(["mkt"], { seo: { status: "CHANGES_REQUESTED", checkedCount: 1 } });
    expect(statuses(s).seo).toBe("CHANGES_REQUESTED");
    expect(pageStatus(STAGES, s)).toEqual({ status: "CHANGES_REQUESTED", currentStageId: "s2" });
  });
});

describe("mark changes done", () => {
  it("puts a Changes requested stage back in review, keeping ticks; approval still required", () => {
    const s = state(["mkt"], { seo: { status: "CHANGES_REQUESTED", checkedCount: 1 } });
    const stage = assertCanResolveChanges("seo", STAGES, s);
    s.get(stage.id)!.status = "PENDING";
    for (const [id, st] of normalize(STAGES, s)) s.get(id)!.status = st;
    expect(statuses(s).seo).toBe("IN_REVIEW");
    expect(pageStatus(STAGES, s)).toEqual({ status: "IN_PROGRESS", currentStageId: "s2" });
    expect(() => assertCanApprove("seo", STAGES, s)).toThrow(/must be ticked/);
  });
  it("goes back to Pending when nothing is ticked (e.g. after a send back)", () => {
    const s = state(["mkt"], { seo: { status: "CHANGES_REQUESTED", checkedCount: 0 } });
    s.get("s2")!.status = "PENDING";
    for (const [id, st] of normalize(STAGES, s)) s.get(id)!.status = st;
    expect(statuses(s).seo).toBe("PENDING");
  });
  it("is refused when there is no open change request", () => {
    expect(() => assertCanResolveChanges("mkt", STAGES, state())).toThrow(/no open change request/);
    expect(() => assertCanResolveChanges("seo", STAGES, state())).toThrow(/not open/);
  });
});

describe("rule 6 — send back", () => {
  const atQa = () => state(["mkt", "seo", "tech"], { qa: { checkedCount: 2 } });

  it("offers only earlier mandatory stages as targets", () => {
    expect(sendBackTargets("gm", STAGES).map((s) => s.key)).toEqual(["mkt", "seo", "tech", "qa", "afsal"]);
    expect(sendBackTargets("mkt", STAGES)).toEqual([]);
  });

  it("QA → Technical resets Technical and QA; page shows Changes requested at Technical", () => {
    const plan = planSendBack("qa", "tech", STAGES, atQa(), "Form does not submit");
    expect(plan.target.key).toBe("tech");
    expect(plan.resetStageIds).toEqual(["s4"]);
    const s = applyResetPlan(plan, atQa());
    for (const [id, st] of normalize(STAGES, s)) s.get(id)!.status = st;
    expect(statuses(s)).toMatchObject({ mkt: "APPROVED", seo: "APPROVED", tech: "CHANGES_REQUESTED", qa: "LOCKED" });
    expect(s.get("s3")!.checkedCount).toBe(0);
    expect(s.get("s4")!.checkedCount).toBe(0);
    expect(pageStatus(STAGES, s)).toEqual({ status: "CHANGES_REQUESTED", currentStageId: "s3" });
  });

  it("resets every stage between target and source, including an approved optional stage", () => {
    const s = state(["mkt", "seo", "tech", "qa", "afsal", "ads"]);
    const plan = planSendBack("gm", "seo", STAGES, s, "Meta title wrong");
    expect(plan.resetStageIds).toEqual(["s3", "s4", "s5", "s6", "s7"]);
  });

  it("resets a later approval even when sent back from an optional stage", () => {
    const s = state(["mkt", "seo", "tech", "qa", "afsal", "gm"]);
    const plan = planSendBack("ads", "tech", STAGES, s, "Tracking tag missing");
    expect(plan.resetStageIds).toEqual(["s4", "s5", "s6", "s7"]);
    const next = applyResetPlan(plan, s);
    expect(pageStatus(STAGES, next).status).toBe("CHANGES_REQUESTED");
  });

  it("requires a comment and a valid earlier mandatory target", () => {
    expect(() => planSendBack("qa", "tech", STAGES, atQa(), "")).toThrow(/comment/);
    expect(() => planSendBack("qa", "gm", STAGES, atQa(), "x")).toThrow(/Cannot send back/);
    expect(() => planSendBack("gm", "ads", STAGES, state(["mkt", "seo", "tech", "qa", "afsal"]), "x")).toThrow(/Cannot send back/);
  });

  it("can only be sent from an actionable stage", () => {
    expect(() => planSendBack("gm", "mkt", STAGES, atQa(), "x")).toThrow(/not open/);
  });
});

describe("rule 7 — page status", () => {
  it("is Not started at stage 1 with nothing ticked", () => {
    expect(pageStatus(STAGES, state()).status).toBe("NOT_STARTED");
  });
  it("is In progress once a stage-1 item is ticked", () => {
    const s = state([], { mkt: { checkedCount: 1 } });
    expect(statuses(s).mkt).toBe("IN_REVIEW");
    expect(pageStatus(STAGES, s).status).toBe("IN_PROGRESS");
  });
  it("is In progress at a later stage with nothing ticked", () => {
    expect(pageStatus(STAGES, state(["mkt"])).status).toBe("IN_PROGRESS");
  });
  it("is Changes requested when sent back to stage 1", () => {
    const s = state([], { mkt: { status: "CHANGES_REQUESTED" } });
    expect(pageStatus(STAGES, s).status).toBe("CHANGES_REQUESTED");
  });
  it("lists the stages a page is waiting at", () => {
    const s = state(["mkt", "seo", "tech", "qa", "afsal"]);
    expect(waitingStageIds(STAGES, s)).toEqual(["s6", "s7"]);
  });
});

describe("reopen (admin)", () => {
  it("rewinds the chain after a mandatory stage", () => {
    const s = state(["mkt", "seo"], { tech: { checkedCount: 1 } });
    const plan = planReopen("seo", STAGES, s, "Slug changed");
    expect(plan.resetStageIds).toEqual(["s3"]);
    const next = applyResetPlan(plan, s);
    for (const [id, st] of normalize(STAGES, next)) next.get(id)!.status = st;
    expect(statuses(next)).toMatchObject({ seo: "IN_REVIEW", tech: "LOCKED" });
  });
  it("refuses a stage that is not approved", () => {
    expect(() => planReopen("seo", STAGES, state(["mkt"]), "x")).toThrow(/not approved/);
  });
});

describe("rule 9 — structural changes", () => {
  const withNew = (order: number): StageDef[] => [
    ...STAGES,
    { id: "s8", key: "legal", name: "Legal", order, isOptional: false, isActive: true },
  ];
  const stateFor = (stages: StageDef[], approved: string[]) => {
    const m: StateMap = new Map();
    for (const s of stages)
      m.set(s.id, { stageId: s.id, status: approved.includes(s.key) ? "APPROVED" : "LOCKED", checkedCount: 0, itemCount: 1 });
    return m;
  };

  it("finds a new mandatory stage inserted before the page's progress", () => {
    const stages = withNew(2.5); // between SEO and Technical
    const s = stateFor(stages, ["mkt", "seo", "tech"]);
    expect(findGaps(stages, s, false)).toEqual(["s8"]);
  });
  it("does not treat a new stage ahead of the page as a gap", () => {
    const stages = withNew(3.5);
    expect(findGaps(stages, stateFor(stages, ["mkt", "seo"]), false)).toEqual([]);
  });
  it("treats every unapproved mandatory stage as a gap on a live-ready page", () => {
    const stages = withNew(8);
    const s = stateFor(stages, ["mkt", "seo", "tech", "qa", "afsal", "gm"]);
    expect(findGaps(stages, s, true)).toEqual(["s8"]);
  });
  it("leaves a not-started page untouched", () => {
    const stages = withNew(0.5);
    expect(findGaps(stages, stateFor(stages, []), false)).toEqual([]);
  });
});
