import { NextResponse, type NextRequest } from "next/server";
import { handle } from "@/lib/errors";
import { requireContentManager } from "@/lib/session";
import { categoryNameSchema } from "@/lib/validation";
import { deleteCategory, renameCategory } from "@/lib/categories";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req: NextRequest, { params }: Ctx) => {
  await requireContentManager();
  const { name } = categoryNameSchema.parse(await req.json());
  return NextResponse.json(await renameCategory((await params).id, name));
});

export const DELETE = handle(async (_req: NextRequest, { params }: Ctx) => {
  await requireContentManager();
  await deleteCategory((await params).id);
  return new NextResponse(null, { status: 204 });
});
