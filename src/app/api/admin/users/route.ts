import { NextResponse, type NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { conflict, handle } from "@/lib/errors";
import { requireAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { userCreateSchema } from "@/lib/validation";

const publicUser = {
  id: true, name: true, email: true, role: true, active: true, createdAt: true,
  stageAssignments: { select: { stageId: true } },
} as const;

export const GET = handle(async () => {
  await requireAdmin();
  return NextResponse.json(await prisma.user.findMany({ orderBy: { createdAt: "asc" }, select: publicUser }));
});

export const POST = handle(async (req: NextRequest) => {
  await requireAdmin();
  const input = userCreateSchema.parse(await req.json());
  if (await prisma.user.findUnique({ where: { email: input.email } })) throw conflict("A user with this email already exists");
  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      role: input.role,
      passwordHash: await bcrypt.hash(input.password, 10),
      stageAssignments: { create: input.stageIds.map((stageId) => ({ stageId })) },
    },
    select: publicUser,
  });
  return NextResponse.json(user, { status: 201 });
});
