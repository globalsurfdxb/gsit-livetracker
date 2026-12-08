import type { NextRequest } from "next/server";
import { handle } from "@/lib/errors";
import { requireActor } from "@/lib/session";
import { pageFilterSchema } from "@/lib/validation";
import { exportRows, toXlsx } from "@/lib/export";

export const GET = handle(async (req: NextRequest) => {
  await requireActor();
  const { header, rows } = await exportRows(pageFilterSchema.parse(Object.fromEntries(req.nextUrl.searchParams)));
  const date = new Date().toISOString().slice(0, 10);
  return new Response(new Uint8Array(await toXlsx(header, rows)), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="gsit-go-live-${date}.xlsx"`,
    },
  });
});
