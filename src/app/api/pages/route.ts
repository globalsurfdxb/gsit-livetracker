import { NextResponse, type NextRequest } from "next/server";
import { handle } from "@/lib/errors";
import { requireActor } from "@/lib/session";
import { listPages } from "@/lib/queries/pages";
import { createPageSchema, pageFilterSchema } from "@/lib/validation";
import { createCustomPage } from "@/lib/workflow/service";

export const GET = handle(async (req: NextRequest) => {
  await requireActor();
  const filters = pageFilterSchema.parse(Object.fromEntries(req.nextUrl.searchParams));
  return NextResponse.json(await listPages(filters));
});

export const POST = handle(async (req: NextRequest) => {
  const actor = await requireActor();
  const input = createPageSchema.parse(await req.json());
  const page = await createCustomPage(actor, input);
  return NextResponse.json(page, { status: 201 });
});
