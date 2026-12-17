import { prisma } from "@/lib/db";
import { adminPage } from "@/lib/admin-guard";
import { UsersAdmin } from "@/components/admin/users-admin";

export const dynamic = "force-dynamic";

export default async function UsersAdminPage() {
  const actor = await adminPage();
  const [users, stages] = await Promise.all([
    prisma.user.findMany({
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, email: true, role: true, active: true, canManageContent: true, stageAssignments: { select: { stageId: true } } },
    }),
    prisma.stage.findMany({ where: { isActive: true }, orderBy: { order: "asc" }, select: { id: true, name: true, isActive: true } }),
  ]);
  return (
    <UsersAdmin
      selfId={actor.id}
      stages={stages}
      users={users.map((u) => ({ ...u, stageIds: u.stageAssignments.map((a) => a.stageId) }))}
    />
  );
}
