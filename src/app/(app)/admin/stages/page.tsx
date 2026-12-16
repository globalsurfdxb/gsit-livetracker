import { prisma } from "@/lib/db";
import { adminPage } from "@/lib/admin-guard";
import { StagesAdmin } from "@/components/admin/stages-admin";

export const dynamic = "force-dynamic";

export default async function StagesAdminPage() {
  await adminPage();
  const [stages, users] = await Promise.all([
    prisma.stage.findMany({
      orderBy: { order: "asc" },
      include: { checklistItems: { orderBy: { order: "asc" } }, assignees: { select: { userId: true } } },
    }),
    prisma.user.findMany({ where: { active: true, role: { not: "VIEWER" } }, orderBy: { name: "asc" }, select: { id: true, name: true, role: true } }),
  ]);
  return (
    <StagesAdmin
      users={users}
      stages={stages.map((s) => ({
        id: s.id,
        key: s.key,
        name: s.name,
        team: s.team,
        order: s.order,
        isOptional: s.isOptional,
        isActive: s.isActive,
        assigneeIds: s.assignees.map((a) => a.userId),
        items: s.checklistItems.map((i) => ({ id: i.id, text: i.text, section: i.section, detail: i.detail, isActive: i.isActive })),
      }))}
    />
  );
}
