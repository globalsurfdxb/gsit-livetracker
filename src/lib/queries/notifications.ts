import "server-only";
import { prisma } from "@/lib/db";

export interface NotificationItem {
  id: string;
  title: string;
  body: string | null;
  pageId: string | null;
  read: boolean;
  at: string;
}

/** The user's latest alerts plus how many are unread. Two small indexed queries, cheap enough to poll. */
export async function listNotifications(userId: string, take = 20) {
  const [rows, unread] = await Promise.all([
    prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);
  const items: NotificationItem[] = rows.map((n) => ({
    id: n.id,
    title: n.title,
    body: n.body,
    pageId: n.pageId,
    read: n.readAt !== null,
    at: n.createdAt.toISOString(),
  }));
  return { items, unread };
}

/** Mark the given alerts (or all of them) as read for this user. */
export async function markNotificationsRead(userId: string, ids?: string[]) {
  await prisma.notification.updateMany({
    where: { userId, readAt: null, ...(ids ? { id: { in: ids } } : {}) },
    data: { readAt: new Date() },
  });
}
