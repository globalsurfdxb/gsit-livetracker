import { NextResponse } from "next/server";
import { handle } from "@/lib/errors";
import { requireActor } from "@/lib/session";
import { listNotifications } from "@/lib/queries/notifications";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  const actor = await requireActor();
  return NextResponse.json(await listNotifications(actor.id), { headers: { "Cache-Control": "no-store" } });
});
