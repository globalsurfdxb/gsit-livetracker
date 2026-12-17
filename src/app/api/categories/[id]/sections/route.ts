import { NextResponse, type NextRequest } from "next/server";
import { handle } from "@/lib/errors";
import { requireContentManager } from "@/lib/session";
import { categoryNameSchema } from "@/lib/validation";
import { createSection } from "@/lib/categories";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req: NextRequest, { params }: Ctx) => {
  await requireContentManager();
  const { name } = categoryNameSchema.parse(await req.json());
  return NextResponse.json(await createSection((await params).id, name), { status: 201 });
});
