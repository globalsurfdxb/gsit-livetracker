import { NextResponse, type NextRequest } from "next/server";
import { handle, notFound } from "@/lib/errors";
import { requireAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { stageUpdateSchema } from "@/lib/validation";
import { withRecompute, withStageReconcile } from "@/lib/workflow/service";
import type { Tx } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req: NextRequest, { params }: Ctx) => {
  await requireAdmin();
  const { id } = await params;
  const input = stageUpdateSchema.parse(await req.json());
  const stage = await prisma.stage.findUnique({ where: { id } });
  if (!stage) throw notFound("Stage not found");

  const change = async (tx: Tx) => {
    const updated = await tx.stage.update({
      where: { id },
      data: { name: input.name, team: input.team, isOptional: input.isOptional, isActive: input.isActive },
    });
    if (input.assigneeIds) {
      await tx.stageAssignee.deleteMany({ where: { stageId: id } });
      await tx.stageAssignee.createMany({ data: input.assigneeIds.map((userId) => ({ stageId: id, userId })), skipDuplicates: true });
    }
    return updated;
  };
  const structural =
    (input.isOptional !== undefined && input.isOptional !== stage.isOptional) ||
    (input.isActive !== undefined && input.isActive !== stage.isActive);
  const updated = structural
    ? await withStageReconcile({ requireForExisting: input.requireForExisting }, change)
    : await withRecompute(change);
  return NextResponse.json(updated);
});
