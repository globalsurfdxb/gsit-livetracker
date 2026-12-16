/**
 * Seed: admin user, stage owners, the 8 approval stages and their draft checklists.
 * Staff names and emails come from prisma/staff.local.json (git-ignored; copy prisma/staff.example.json).
 * Passwords come from SEED_ADMIN_PASSWORD / SEED_DEFAULT_PASSWORD in .env — there are no built-in defaults.
 * Idempotent — safe to re-run. Existing checklists are NOT overwritten once a stage has items,
 * so edits made in Admin → Stages survive a re-seed.
 * Next step after seeding: npm run import:menu -- ./GS_IT_Final_Menu.xlsx
 */
import { PrismaClient, type Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { withStageReconcile } from "../src/lib/workflow/service";
import { REVIEW_CHECKLIST, type ChecklistSeedItem } from "./review-checklist";

const prisma = new PrismaClient();

const STAGES = [
  {
    key: "mkt", name: "Marketing", order: 1, isOptional: false,
    items: [
      "Content matches approved copy and brand voice",
      "Headings, CTAs and service names are correct",
      "Images and banners approved",
      "Contact details are correct",
      "No placeholder text",
      "Spelling and grammar checked",
    ],
  },
  {
    key: "content", name: "Content writing", order: 2, isOptional: false,
    items: [
      "Page copy written to the approved brief",
      "Tone matches the GS IT brand voice",
      "Headings, CTAs and service names finalised",
      "Facts, figures and claims verified",
      "Spelling and grammar checked",
      "No placeholder text",
    ],
  },
  {
    key: "seo", name: "SEO", order: 3, isOptional: false,
    items: [
      "Meta title and description set",
      "One H1 containing the focus keyword",
      "Final URL slug confirmed",
      "Alt text on all images",
      "Internal links in place",
      "Canonical tag and schema markup",
      "301 redirect from old URL mapped",
      "Page is indexable",
    ],
  },
  {
    key: "tech", name: "Technical", order: 4, isOptional: false,
    items: [
      "Built to the approved design",
      "Responsive on desktop, tablet and mobile",
      "Forms submit and notification emails arrive",
      "No broken links",
      "Images optimised and page speed acceptable",
      "SSL valid with no mixed content",
      "Analytics / GTM firing",
    ],
  },
  {
    key: "qa", name: "QA", order: 5, isOptional: false,
    items: [
      "Functional test passed",
      "Cross-browser: Chrome, Safari, Edge, Firefox",
      "Tested on real mobile devices",
      "Form validation works",
      "Content matches approved copy",
      "All logged bugs closed",
    ],
  },
  {
    key: "afsal", name: "Review", order: 6, isOptional: false,
    items: REVIEW_CHECKLIST,
  },
  {
    key: "ads", name: "Ads", order: 7, isOptional: true,
    items: ["Suitable as an ad landing page", "Conversion / ad tracking tags firing", "Ad copy matches the page offer"],
  },
  {
    key: "gm", name: "Final approval", order: 8, isOptional: false,
    items: ["Business messaging approved", "Ready to go live"],
  },
];

async function upsertUser(name: string, email: string, role: Role, password: string) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return existing;
  return prisma.user.create({ data: { name, email, role, passwordHash: await bcrypt.hash(password, 10) } });
}

interface Person {
  name: string;
  email: string;
}
interface StaffFile {
  viewer?: Person;
  owners: Record<string, Person & { team: string }>;
}

function loadStaff(): { staff: StaffFile; source: string } {
  const dir = path.join(process.cwd(), "prisma");
  const local = path.join(dir, "staff.local.json");
  const file = existsSync(local) ? local : path.join(dir, "staff.example.json");
  return { staff: JSON.parse(readFileSync(file, "utf8")) as StaffFile, source: path.basename(file) };
}

function requirePassword(name: string): string {
  const v = process.env[name];
  if (!v || v.length < 10) throw new Error(`${name} must be set in .env (at least 10 characters) before seeding`);
  return v;
}

async function main() {
  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  if (!adminEmail) throw new Error("SEED_ADMIN_EMAIL must be set in .env before seeding");
  const adminPassword = requirePassword("SEED_ADMIN_PASSWORD");
  const defaultPassword = requirePassword("SEED_DEFAULT_PASSWORD");
  const { staff, source } = loadStaff();
  console.log(`Staff from prisma/${source}`);

  await upsertUser("Administrator", adminEmail, "ADMIN", adminPassword);
  if (staff.viewer) await upsertUser(staff.viewer.name, staff.viewer.email.toLowerCase(), "VIEWER", defaultPassword);

  await withStageReconcile({ requireForExisting: false }, async (tx) => {
    for (const s of STAGES) {
      const person = staff.owners[s.key];
      const stage = await tx.stage.upsert({
        where: { key: s.key },
        create: { key: s.key, name: s.name, team: person?.team ?? s.name, order: s.order, isOptional: s.isOptional },
        update: {},
      });
      if (person) {
        const owner = await upsertUser(person.name, person.email.toLowerCase(), "MEMBER", defaultPassword);
        await tx.stageAssignee.upsert({
          where: { stageId_userId: { stageId: stage.id, userId: owner.id } },
          create: { stageId: stage.id, userId: owner.id },
          update: {},
        });
      }
      if ((await tx.checklistItem.count({ where: { stageId: stage.id } })) === 0) {
        await tx.checklistItem.createMany({
          data: (s.items as (string | ChecklistSeedItem)[]).map((it, i) => ({
            stageId: stage.id,
            ...(typeof it === "string" ? { text: it } : it),
            order: i + 1,
          })),
        });
      }
    }
  });

  console.log(`Seeded ${STAGES.length} stages. Admin: ${adminEmail}. Stage owners and viewer use SEED_DEFAULT_PASSWORD.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
