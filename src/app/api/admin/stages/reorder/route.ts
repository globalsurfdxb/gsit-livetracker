import { NextResponse, type NextRequest } from "next/server";
import { badRequest, handle } from "@/lib/errors";
import { requireAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { stageReorderSchema } from "@/lib/validation";
import { withStageReconcile } from "@/lib/workflow/service";

export const POST = handle(async (req: NextRequest) => {
  await requireAdmin();
  const input = stageReorderSchema.parse(await req.json());
  const all = await prisma.stage.findMany({ select: { id: true } });
  const given = new Set(input.stageIds);
  if (given.size !== all.length || !all.every((s) => given.has(s.id))) throw badRequest("stageIds must list every stage exactly once");
  await withStageReconcile({ requireForExisting: input.requireForExisting }, async (tx) => {
    for (const [i, id] of input.stageIds.entries()) await tx.stage.update({ where: { id }, data: { order: i + 1 } });
  });
  return NextResponse.json({ ok: true });
});
