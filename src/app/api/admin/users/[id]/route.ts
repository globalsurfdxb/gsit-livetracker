import { NextResponse, type NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { conflict, forbidden, handle, notFound } from "@/lib/errors";
import { requireAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { userUpdateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req: NextRequest, { params }: Ctx) => {
  const actor = await requireAdmin();
  const { id } = await params;
  const input = userUpdateSchema.parse(await req.json());
  if (!(await prisma.user.findUnique({ where: { id } }))) throw notFound("User not found");
  if (input.email) {
    const taken = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
    if (taken && taken.id !== id) throw conflict("Another user already has this email");
  }
  if (id === actor.id && (input.active === false || (input.role && input.role !== "ADMIN"))) {
    throw forbidden("You cannot deactivate or demote your own account");
  }
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      data: {
        name: input.name,
        email: input.email,
        role: input.role,
        active: input.active,
        canManageContent: input.canManageContent,
        ...(input.password ? { passwordHash: await bcrypt.hash(input.password, 10) } : {}),
      },
    });
    if (input.stageIds) {
      await tx.stageAssignee.deleteMany({ where: { userId: id } });
      await tx.stageAssignee.createMany({ data: input.stageIds.map((stageId) => ({ stageId, userId: id })), skipDuplicates: true });
    }
  });
  return NextResponse.json({ ok: true });
});
