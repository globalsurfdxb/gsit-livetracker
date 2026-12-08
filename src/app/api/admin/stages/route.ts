import { NextResponse, type NextRequest } from "next/server";
import { conflict, handle } from "@/lib/errors";
import { requireAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { stageCreateSchema } from "@/lib/validation";
import { withStageReconcile } from "@/lib/workflow/service";

export const GET = handle(async () => {
  await requireAdmin();
  const stages = await prisma.stage.findMany({
    orderBy: { order: "asc" },
    include: {
      checklistItems: { orderBy: { order: "asc" } },
      assignees: { include: { user: { select: { id: true, name: true, email: true } } } },
    },
  });
  return NextResponse.json(stages);
});

export const POST = handle(async (req: NextRequest) => {
  await requireAdmin();
  const input = stageCreateSchema.parse(await req.json());
  if (await prisma.stage.findUnique({ where: { key: input.key } })) throw conflict(`Stage key "${input.key}" already exists`);
  const stage = await withStageReconcile({ requireForExisting: input.requireForExisting }, async (tx) => {
    const all = await tx.stage.findMany({ orderBy: { order: "asc" }, select: { id: true } });
    const created = await tx.stage.create({
      data: { key: input.key, name: input.name, team: input.team, isOptional: input.isOptional, order: 0 },
    });
    const at = input.afterStageId ? all.findIndex((s) => s.id === input.afterStageId) + 1 : all.length;
    const ids = all.map((s) => s.id);
    ids.splice(at <= 0 && input.afterStageId ? all.length : at, 0, created.id);
    for (const [i, id] of ids.entries()) await tx.stage.update({ where: { id }, data: { order: i + 1 } });
    return created;
  });
  return NextResponse.json(stage, { status: 201 });
});
