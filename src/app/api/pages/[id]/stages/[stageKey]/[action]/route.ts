/**
 * POST /api/pages/:id/stages/:stageKey/check            { itemId, checked }
 * POST /api/pages/:id/stages/:stageKey/approve          { comment?, version? }
 * POST /api/pages/:id/stages/:stageKey/request-changes  { comment, version? }
 * POST /api/pages/:id/stages/:stageKey/resolve-changes  { comment?, version? }
 * POST /api/pages/:id/stages/:stageKey/send-back        { toStageKey, comment, version? }
 * POST /api/pages/:id/stages/:stageKey/reopen           { comment }   (admin)
 */
import { NextResponse, type NextRequest } from "next/server";
import { handle, notFound } from "@/lib/errors";
import { requireActor } from "@/lib/session";
import { approveSchema, checkSchema, reopenSchema, requestChangesSchema, resolveChangesSchema, sendBackSchema } from "@/lib/validation";
import { approveStage, reopenStage, requestChanges, resolveChanges, sendBack, setCheck } from "@/lib/workflow/service";

type Ctx = { params: Promise<{ id: string; stageKey: string; action: string }> };

export const POST = handle(async (req: NextRequest, { params }: Ctx) => {
  const actor = await requireActor();
  const { id: pageId, stageKey, action } = await params;
  const body = await req.json().catch(() => ({}));
  switch (action) {
    case "check": {
      const input = checkSchema.parse(body);
      return NextResponse.json(await setCheck(actor, { pageId, stageKey, ...input }));
    }
    case "approve":
      await approveStage(actor, { pageId, stageKey, ...approveSchema.parse(body) });
      break;
    case "request-changes":
      await requestChanges(actor, { pageId, stageKey, ...requestChangesSchema.parse(body) });
      break;
    case "resolve-changes":
      await resolveChanges(actor, { pageId, stageKey, ...resolveChangesSchema.parse(body) });
      break;
    case "send-back":
      await sendBack(actor, { pageId, stageKey, ...sendBackSchema.parse(body) });
      break;
    case "reopen":
      await reopenStage(actor, { pageId, stageKey, ...reopenSchema.parse(body) });
      break;
    default:
      throw notFound(`Unknown action "${action}"`);
  }
  return NextResponse.json({ ok: true });
});
