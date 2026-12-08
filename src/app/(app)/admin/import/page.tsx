import { adminPage } from "@/lib/admin-guard";
import { ImportAdmin } from "@/components/admin/import-admin";

export default async function ImportPage() {
  await adminPage();
  return <ImportAdmin />;
}
