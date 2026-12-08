import { pageActor } from "@/lib/session";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChangePasswordForm } from "@/components/account/change-password-form";

export default async function AccountPage() {
  const actor = await pageActor();
  const stages = actor.stageIds.length
    ? await prisma.stage.findMany({ where: { id: { in: actor.stageIds } }, orderBy: { order: "asc" }, select: { name: true } })
    : [];
  return (
    <div className="grid gap-6">
      <PageHeader title="My account" description="Your profile and sign-in details." />
      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Card>
          <CardHeader>
            <CardTitle>Profile</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[7rem_1fr] gap-y-3 text-sm">
              <dt className="text-muted-foreground">Name</dt>
              <dd className="font-medium">{actor.name}</dd>
              <dt className="text-muted-foreground">Email</dt>
              <dd>{actor.email}</dd>
              <dt className="text-muted-foreground">Role</dt>
              <dd className="capitalize">{actor.role.toLowerCase()}</dd>
              <dt className="text-muted-foreground">Stages</dt>
              <dd>{stages.map((s) => s.name).join(", ") || "—"}</dd>
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Change password</CardTitle>
            <CardDescription>At least 10 characters. You stay signed in after changing it.</CardDescription>
          </CardHeader>
          <CardContent>
            <ChangePasswordForm />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
