/** DELETE /api/activity/:id/comment  (admin) — remove the comment text from one activity entry */
import { NextResponse, type NextRequest } from "next/server";
import { handle } from "@/lib/errors";
import { requireActor } from "@/lib/session";
import { deleteActivityComment } from "@/lib/workflow/service";

type Ctx = { params: Promise<{ id: string }> };

export const DELETE = handle(async (_req: NextRequest, { params }: Ctx) => {
  const actor = await requireActor();
  await deleteActivityComment(actor, (await params).id);
  return new NextResponse(null, { status: 204 });
});
