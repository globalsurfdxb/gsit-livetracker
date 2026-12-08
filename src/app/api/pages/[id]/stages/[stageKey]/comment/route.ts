/** DELETE /api/pages/:id/stages/:stageKey/comment  (admin) — clear the stage's latest comment */
import { NextResponse, type NextRequest } from "next/server";
import { handle } from "@/lib/errors";
import { requireActor } from "@/lib/session";
import { deleteStageComment } from "@/lib/workflow/service";

type Ctx = { params: Promise<{ id: string; stageKey: string }> };

export const DELETE = handle(async (_req: NextRequest, { params }: Ctx) => {
  const actor = await requireActor();
  const { id: pageId, stageKey } = await params;
  await deleteStageComment(actor, { pageId, stageKey });
  return new NextResponse(null, { status: 204 });
});
