/**
 * Usage: npm run import:menu -- ./GS_IT_Final_Menu.xlsx [--dry-run]
 * Reads the "Final Menu " sheet and upserts categories, sections and pages (keyed on code).
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "../src/lib/db";
import { applyMenu, diffMenu, parseMenuWorkbook } from "../src/lib/import/menu";

async function main() {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith("--"));
  const dryRun = args.includes("--dry-run");
  if (!file) throw new Error("Usage: npm run import:menu -- ./GS_IT_Final_Menu.xlsx [--dry-run]");

  const rows = await parseMenuWorkbook(await readFile(path.resolve(file)));
  const diff = await diffMenu(prisma, rows);
  const t = diff.totals;
  console.log(`Parsed ${t.pages} pages (level 1: ${t.level1}, level 2: ${t.level2}, level 3: ${t.level3})`);
  console.log(`New: ${diff.added.length}  Changed: ${diff.changed.length}  Unchanged: ${diff.unchanged}  Missing from file: ${diff.missing.length}`);
  for (const c of diff.changed) console.log(`  ~ ${c.row.code} ${c.changes.join("; ")}`);
  for (const m of diff.missing) console.log(`  ? ${m.code} ${m.title} (in database, not in file — left unchanged)`);
  if (dryRun) return;

  const admin = await prisma.user.findFirst({ where: { role: "ADMIN" }, orderBy: { createdAt: "asc" } });
  const res = await applyMenu(prisma, rows, admin?.id ?? null);
  console.log(`Imported: ${res.created} created, ${res.updated} updated.`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
