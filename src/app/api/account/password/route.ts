/** POST /api/account/password — any signed-in user (viewers included) changes their own password. */
import { NextResponse, type NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { badRequest, handle } from "@/lib/errors";
import { requireActor } from "@/lib/session";
import { prisma } from "@/lib/db";
import { changePasswordSchema } from "@/lib/validation";

export const POST = handle(async (req: NextRequest) => {
  const actor = await requireActor();
  const input = changePasswordSchema.parse(await req.json());
  const user = await prisma.user.findUniqueOrThrow({ where: { id: actor.id } });
  if (!(await bcrypt.compare(input.currentPassword, user.passwordHash))) throw badRequest("Current password is incorrect");
  await prisma.user.update({ where: { id: actor.id }, data: { passwordHash: await bcrypt.hash(input.newPassword, 10) } });
  return NextResponse.json({ ok: true });
});
