import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handle } from "@/lib/errors";
import { requireActor } from "@/lib/session";
import { markNotificationsRead } from "@/lib/queries/notifications";

const schema = z.object({ ids: z.array(z.string().min(1)).max(100).optional() });

/** Body { ids } marks those alerts read; an empty body marks all of them. */
export const POST = handle(async (req: NextRequest) => {
  const actor = await requireActor();
  const { ids } = schema.parse(await req.json().catch(() => ({})));
  await markNotificationsRead(actor.id, ids);
  return new NextResponse(null, { status: 204 });
});
