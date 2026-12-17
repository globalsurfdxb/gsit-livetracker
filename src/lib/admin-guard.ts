import "server-only";
import { notFound } from "next/navigation";
import { pageActor } from "@/lib/session";

/** Admin screens: non-admins get a 404 rather than a hint that the page exists. */
export async function adminPage() {
  const actor = await pageActor();
  if (actor.role !== "ADMIN") notFound();
  return actor;
}

/** Screens for admins and members allowed to manage pages and categories. */
export async function contentManagerPage() {
  const actor = await pageActor();
  if (!actor.canManageContent) notFound();
  return actor;
}
