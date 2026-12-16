import { NextResponse, type NextRequest } from "next/server";
import { handle, notFound } from "@/lib/errors";
import { requireAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { itemCreateSchema } from "@/lib/validation";
import { withRecompute } from "@/lib/workflow/service";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req: NextRequest, { params }: Ctx) => {
  await requireAdmin();
  const { id } = await params;
  const input = itemCreateSchema.parse(await req.json());
  if (!(await prisma.stage.findUnique({ where: { id } }))) throw notFound("Stage not found");
  const item = await withRecompute(async (tx) => {
    const max = await tx.checklistItem.aggregate({ where: { stageId: id }, _max: { order: true } });
    return tx.checklistItem.create({ data: { stageId: id, text: input.text, section: input.section, detail: input.detail, order: (max._max.order ?? 0) + 1 } });
  });
  return NextResponse.json(item, { status: 201 });
});
