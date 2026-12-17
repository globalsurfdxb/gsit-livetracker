import { NextResponse, type NextRequest } from "next/server";
import { handle, notFound } from "@/lib/errors";
import { requireAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { itemUpdateSchema } from "@/lib/validation";
import { withRecompute } from "@/lib/workflow/service";

type Ctx = { params: Promise<{ id: string }> };

/** Items are never hard-deleted (ticks and history reference them); deactivate instead. */
export const PATCH = handle(async (req: NextRequest, { params }: Ctx) => {
  await requireAdmin();
  const { id } = await params;
  const input = itemUpdateSchema.parse(await req.json());
  if (!(await prisma.checklistItem.findUnique({ where: { id } }))) throw notFound("Checklist item not found");
  const item = await withRecompute((tx) => tx.checklistItem.update({ where: { id }, data: input }));
  return NextResponse.json(item);
});

/** Permanently delete an item and its ticks on every page. Stage progress is recalculated. */
export const DELETE = handle(async (_req: NextRequest, { params }: Ctx) => {
  await requireAdmin();
  const { id } = await params;
  if (!(await prisma.checklistItem.findUnique({ where: { id } }))) throw notFound("Checklist item not found");
  await withRecompute((tx) => tx.checklistItem.delete({ where: { id } }));
  return new NextResponse(null, { status: 204 });
});
