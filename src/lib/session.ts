import "server-only";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { forbidden, unauthorized } from "@/lib/errors";
import { redirect } from "next/navigation";

export type Role = "ADMIN" | "MEMBER" | "VIEWER";
export interface Actor {
  id: string;
  name: string;
  email: string;
  role: Role;
  /** Stage ids this user is assigned to */
  stageIds: string[];
  /** May delete pages and manage categories (always true for admins) */
  canManageContent: boolean;
}

/** Current user, re-read from the database so role / active changes apply immediately. */
export async function getActor(): Promise<Actor | null> {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  const user = await prisma.user.findUnique({
    where: { id },
    include: { stageAssignments: { select: { stageId: true } } },
  });
  if (!user || !user.active) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    stageIds: user.stageAssignments.map((a) => a.stageId),
    canManageContent: user.role === "ADMIN" || (user.role === "MEMBER" && user.canManageContent),
  };
}

/** For API handlers: throws 401. */
export async function requireActor(): Promise<Actor> {
  const actor = await getActor();
  if (!actor) throw unauthorized();
  return actor;
}

export async function requireAdmin(): Promise<Actor> {
  const actor = await requireActor();
  if (actor.role !== "ADMIN") throw forbidden("Admin only");
  return actor;
}

/** For API handlers: admins, plus members given "delete pages and manage categories". */
export async function requireContentManager(): Promise<Actor> {
  const actor = await requireActor();
  if (!actor.canManageContent) throw forbidden("You don't have permission to manage pages and categories");
  return actor;
}

/** For server components: redirects to /login. */
export async function pageActor(): Promise<Actor> {
  const actor = await getActor();
  if (!actor) redirect("/login");
  return actor;
}

export function canActOnStage(actor: Pick<Actor, "role" | "stageIds">, stageId: string): boolean {
  if (actor.role === "ADMIN") return true;
  if (actor.role === "VIEWER") return false;
  return actor.stageIds.includes(stageId);
}

export function assertCanWrite(actor: Actor) {
  if (actor.role === "VIEWER") throw forbidden("Viewers have read-only access");
}
