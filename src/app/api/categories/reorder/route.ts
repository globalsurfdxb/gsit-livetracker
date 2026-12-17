import { NextResponse, type NextRequest } from "next/server";
import { handle } from "@/lib/errors";
import { requireContentManager } from "@/lib/session";
import { reorderIdsSchema } from "@/lib/validation";
import { reorderCategories } from "@/lib/categories";

export const POST = handle(async (req: NextRequest) => {
  await requireContentManager();
  const { ids } = reorderIdsSchema.parse(await req.json());
  await reorderCategories(ids);
  return new NextResponse(null, { status: 204 });
});
