import "server-only";
import { prisma } from "@/lib/db";
import { conflict, forbidden, notFound } from "@/lib/errors";

/** Category and section changes. Callers check the "manage categories" permission first. */

export async function createCategory(name: string) {
  if (await prisma.category.findUnique({ where: { name } })) throw conflict(`A category called "${name}" already exists`);
  const max = await prisma.category.aggregate({ _max: { order: true } });
  return prisma.category.create({ data: { name, order: (max._max.order ?? 0) + 1 } });
}

export async function renameCategory(id: string, name: string) {
  const existing = await prisma.category.findUnique({ where: { name } });
  if (existing && existing.id !== id) throw conflict(`A category called "${name}" already exists`);
  if (!(await prisma.category.findUnique({ where: { id } }))) throw notFound("Category not found");
  return prisma.category.update({ where: { id }, data: { name } });
}

export async function deleteCategory(id: string) {
  const cat = await prisma.category.findUnique({ where: { id }, include: { _count: { select: { pages: true } } } });
  if (!cat) throw notFound("Category not found");
  if (cat._count.pages) throw forbidden(`Move or delete its ${cat._count.pages} pages first`);
  await prisma.category.delete({ where: { id } }); // sections go with it
}

export async function reorderCategories(ids: string[]) {
  await prisma.$transaction(ids.map((id, i) => prisma.category.update({ where: { id }, data: { order: i + 1 } })));
}

export async function createSection(categoryId: string, name: string) {
  if (!(await prisma.category.findUnique({ where: { id: categoryId } }))) throw notFound("Category not found");
  if (await prisma.section.findUnique({ where: { categoryId_name: { categoryId, name } } })) {
    throw conflict(`This category already has a section called "${name}"`);
  }
  const max = await prisma.section.aggregate({ where: { categoryId }, _max: { order: true } });
  return prisma.section.create({ data: { categoryId, name, order: (max._max.order ?? 0) + 1 } });
}

export async function renameSection(id: string, name: string) {
  const section = await prisma.section.findUnique({ where: { id } });
  if (!section) throw notFound("Section not found");
  const clash = await prisma.section.findUnique({ where: { categoryId_name: { categoryId: section.categoryId, name } } });
  if (clash && clash.id !== id) throw conflict(`This category already has a section called "${name}"`);
  return prisma.section.update({ where: { id }, data: { name } });
}

export async function deleteSection(id: string) {
  const section = await prisma.section.findUnique({ where: { id }, include: { _count: { select: { pages: true } } } });
  if (!section) throw notFound("Section not found");
  if (section._count.pages) throw forbidden(`Move or delete its ${section._count.pages} pages first`);
  await prisma.section.delete({ where: { id } });
}
