import { prisma } from "@/lib/db";
import { contentManagerPage } from "@/lib/admin-guard";
import { CategoriesAdmin } from "@/components/admin/categories-admin";

export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  await contentManagerPage();
  const categories = await prisma.category.findMany({
    orderBy: { order: "asc" },
    include: {
      _count: { select: { pages: true } },
      sections: { orderBy: { order: "asc" }, include: { _count: { select: { pages: true } } } },
    },
  });
  return (
    <CategoriesAdmin
      categories={categories.map((c) => ({
        id: c.id,
        name: c.name,
        pages: c._count.pages,
        sections: c.sections.map((s) => ({ id: s.id, name: s.name, pages: s._count.pages })),
      }))}
    />
  );
}
