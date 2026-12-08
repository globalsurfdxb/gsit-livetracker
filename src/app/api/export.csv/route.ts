import type { NextRequest } from "next/server";
import { handle } from "@/lib/errors";
import { requireActor } from "@/lib/session";
import { pageFilterSchema } from "@/lib/validation";
import { exportRows, toCsv } from "@/lib/export";

export const GET = handle(async (req: NextRequest) => {
  await requireActor();
  const { header, rows } = await exportRows(pageFilterSchema.parse(Object.fromEntries(req.nextUrl.searchParams)));
  const date = new Date().toISOString().slice(0, 10);
  return new Response(toCsv(header, rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="gsit-go-live-${date}.csv"`,
    },
  });
});
