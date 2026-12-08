import { NextResponse, type NextRequest } from "next/server";
import { handle, notFound } from "@/lib/errors";
import { requireActor } from "@/lib/session";
import { getPageDetail } from "@/lib/queries/pages";
import { pageLinksSchema } from "@/lib/validation";
import { deleteCustomPage, updatePageLinks } from "@/lib/workflow/service";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (_req: NextRequest, { params }: Ctx) => {
  await requireActor();
  const detail = await getPageDetail((await params).id);
  if (!detail) throw notFound("Page not found");
  return NextResponse.json(detail);
});

export const PATCH = handle(async (req: NextRequest, { params }: Ctx) => {
  const actor = await requireActor();
  const input = pageLinksSchema.parse(await req.json());
  const page = await updatePageLinks(actor, { pageId: (await params).id, ...input });
  return NextResponse.json(page);
});

export const DELETE = handle(async (_req: NextRequest, { params }: Ctx) => {
  const actor = await requireActor();
  await deleteCustomPage(actor, (await params).id);
  return new NextResponse(null, { status: 204 });
});
