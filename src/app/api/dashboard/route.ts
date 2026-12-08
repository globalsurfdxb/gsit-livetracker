import { NextResponse } from "next/server";
import { handle } from "@/lib/errors";
import { requireActor } from "@/lib/session";
import { getDashboard, getMyQueue, getNeedsAttention } from "@/lib/queries/dashboard";

export const GET = handle(async () => {
  const actor = await requireActor();
  const [summary, needsAttention, myQueue] = await Promise.all([
    getDashboard(),
    getNeedsAttention(),
    getMyQueue(actor.stageIds),
  ]);
  return NextResponse.json({ ...summary, needsAttention, myQueue });
});
