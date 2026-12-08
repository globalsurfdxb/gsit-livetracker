import { NextResponse, type NextRequest } from "next/server";
import { badRequest, handle } from "@/lib/errors";
import { requireAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { itemReorderSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req: NextRequest, { params }: Ctx) => {
  await requireAdmin();
  const { id } = await params;
  const input = itemReorderSchema.parse(await req.json());
  const items = await prisma.checklistItem.findMany({ where: { stageId: id }, select: { id: true } });
  const given = new Set(input.itemIds);
  if (given.size !== items.length || !items.every((i) => given.has(i.id))) throw badRequest("itemIds must list every item of the stage once");
  await prisma.$transaction(input.itemIds.map((itemId, i) => prisma.checklistItem.update({ where: { id: itemId }, data: { order: i + 1 } })));
  return NextResponse.json({ ok: true });
});
