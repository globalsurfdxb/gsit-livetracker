import { NextResponse, type NextRequest } from "next/server";
import { handle } from "@/lib/errors";
import { requireContentManager } from "@/lib/session";
import { categoryNameSchema } from "@/lib/validation";
import { createCategory } from "@/lib/categories";

export const POST = handle(async (req: NextRequest) => {
  await requireContentManager();
  const { name } = categoryNameSchema.parse(await req.json());
  return NextResponse.json(await createCategory(name), { status: 201 });
});
