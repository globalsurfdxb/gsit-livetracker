/** POST /api/import (multipart: file) — ?dryRun=1 returns the diff only; otherwise applies it. */
import { NextResponse, type NextRequest } from "next/server";
import { badRequest, handle } from "@/lib/errors";
import { requireAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { applyMenu, diffMenu, parseMenuWorkbook } from "@/lib/import/menu";

const MAX_BYTES = 5 * 1024 * 1024;

export const POST = handle(async (req: NextRequest) => {
  const actor = await requireAdmin();
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw badRequest("Upload an .xlsx file in the 'file' field");
  if (file.size > MAX_BYTES) throw badRequest("File is larger than 5 MB");
  if (!file.name.toLowerCase().endsWith(".xlsx")) throw badRequest("Only .xlsx files are supported");

  let rows;
  try {
    rows = await parseMenuWorkbook(Buffer.from(await file.arrayBuffer()));
  } catch (e) {
    throw badRequest(e instanceof Error ? e.message : "Could not read the workbook");
  }
  const diff = await diffMenu(prisma, rows);
  if (req.nextUrl.searchParams.get("dryRun") === "1") return NextResponse.json({ diff });
  const result = await applyMenu(prisma, rows, actor.id);
  return NextResponse.json({ diff, result });
});
