"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { selectCls } from "@/components/pages/pages-table";
import { Copy } from "lucide-react";
import { TempPasswordField, copyText } from "./temp-password";

type Role = "ADMIN" | "MEMBER" | "VIEWER";
interface UserRow {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  canManageContent: boolean;
  stageIds: string[];
}
interface StageOpt {
  id: string;
  name: string;
  isActive: boolean;
}

const ROLE_HELP: Record<Role, string> = {
  ADMIN: "Full access, including admin screens and any stage",
  MEMBER: "Acts on the stages they are assigned to",
  VIEWER: "Read-only",
};

export function UsersAdmin({ users, stages, selfId }: { users: UserRow[]; stages: StageOpt[]; selfId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(msg);
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    } finally {
      setBusy(false);
      start(() => router.refresh());
    }
  };
  const disabled = busy || pending;
  const stageName = new Map(stages.map((s) => [s.id, s.name]));

  return (
    <div className="grid gap-6">
      <PageHeader title="Users" description="Accounts, names and emails, roles, stage assignments and password resets." />

      <div className="overflow-x-auto rounded-xl border bg-card shadow-xs">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-left font-medium">User</th>
              <th className="px-3 py-2 text-left font-medium">Role</th>
              <th className="px-3 py-2 text-left font-medium">Stages</th>
              <th className="px-3 py-2 text-left font-medium">Status</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <UserRowView key={u.id} user={u} stages={stages} stageName={stageName} self={u.id === selfId} run={run} disabled={disabled} />
            ))}
          </tbody>
        </table>
      </div>

      <NewUser stages={stages} run={run} disabled={disabled} />
    </div>
  );
}

function UserRowView({
  user,
  stages,
  stageName,
  self,
  run,
  disabled,
}: {
  user: UserRow;
  stages: StageOpt[];
  stageName: Map<string, string>;
  self: boolean;
  run: (fn: () => Promise<unknown>, msg: string) => Promise<boolean>;
  disabled: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [stageIds, setStageIds] = useState(user.stageIds);
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [password, setPassword] = useState("");
  const [lastReset, setLastReset] = useState<string | null>(null);
  const url = `/api/admin/users/${user.id}`;
  return (
    <>
      <tr className={cn("border-t", !user.active && "opacity-60")}>
        <td className="px-3 py-2">
          <div className="font-medium">{user.name}{self && <span className="ml-1 text-xs text-muted-foreground">(you)</span>}</div>
          <div className="text-xs text-muted-foreground">{user.email}</div>
        </td>
        <td className="px-3 py-2">
          <select
            aria-label={`Role for ${user.name}`}
            className={selectCls}
            value={user.role}
            disabled={disabled || self}
            onChange={(e) => run(() => api(url, "PATCH", { role: e.target.value }), "Role updated")}
          >
            {(["ADMIN", "MEMBER", "VIEWER"] as Role[]).map((r) => (
              <option key={r} value={r} title={ROLE_HELP[r]}>{r.toLowerCase()}</option>
            ))}
          </select>
        </td>
        <td className="px-3 py-2 text-xs">
          {user.stageIds.map((id) => stageName.get(id)).filter(Boolean).join(", ") || "—"}
          {user.role === "MEMBER" && user.canManageContent && (
            <span className="mt-0.5 block text-muted-foreground">Can delete pages and manage categories</span>
          )}
        </td>
        <td className="px-3 py-2">
          <label className="flex items-center gap-1.5 text-xs">
            <input
              type="checkbox"
              className="size-4"
              checked={user.active}
              disabled={disabled || self}
              onChange={(e) => run(() => api(url, "PATCH", { active: e.target.checked }), e.target.checked ? "User activated" : "User deactivated")}
            />
            Active
          </label>
        </td>
        <td className="px-3 py-2 text-right">
          <Button size="sm" variant="outline" onClick={() => setEditing((x) => !x)}>{editing ? "Close" : "Edit"}</Button>
        </td>
      </tr>
      {editing && (
        <tr className="bg-muted/30">
          <td colSpan={5} className="px-3 py-3">
            <form
              className="mb-4 grid gap-3 border-b pb-4 md:grid-cols-[1fr_1fr_auto] md:items-end"
              onSubmit={(e) => {
                e.preventDefault();
                run(() => api(url, "PATCH", { name: name.trim(), email: email.trim() }), "Name and email saved");
              }}
            >
              <div className="grid gap-1">
                <Label className="text-xs" htmlFor={`name-${user.id}`}>Name</Label>
                <Input id={`name-${user.id}`} value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} />
              </div>
              <div className="grid gap-1">
                <Label className="text-xs" htmlFor={`email-${user.id}`}>Email (used to sign in)</Label>
                <Input id={`email-${user.id}`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <Button
                size="sm"
                type="submit"
                disabled={disabled || name.trim().length < 2 || !email.trim() || (name.trim() === user.name && email.trim().toLowerCase() === user.email)}
              >
                Save name and email
              </Button>
              {email.trim().toLowerCase() !== user.email && (
                <p className="text-xs text-muted-foreground md:col-span-3">
                  After saving, {self ? "you" : "this user"} must sign in with the new email. The password does not change.
                </p>
              )}
            </form>
            <div className="grid gap-3 md:grid-cols-2">
              <fieldset>
                <legend className="mb-1 text-xs font-medium">Stage assignments</legend>
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  {stages.map((s) => (
                    <label key={s.id} className="flex items-center gap-1.5 text-sm">
                      <input
                        type="checkbox"
                        className="size-4"
                        checked={stageIds.includes(s.id)}
                        onChange={(e) => setStageIds(e.target.checked ? [...stageIds, s.id] : stageIds.filter((x) => x !== s.id))}
                      />
                      {s.name}
                    </label>
                  ))}
                </div>
                <Button size="sm" className="mt-2" disabled={disabled} onClick={() => run(() => api(url, "PATCH", { stageIds }), "Assignments saved")}>
                  Save assignments
                </Button>
                {user.role === "MEMBER" && (
                  <label className="mt-4 flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="mt-0.5 size-4"
                      checked={user.canManageContent}
                      disabled={disabled}
                      onChange={(e) =>
                        run(
                          () => api(url, "PATCH", { canManageContent: e.target.checked }),
                          e.target.checked ? "Permission given" : "Permission removed",
                        )
                      }
                    />
                    <span>
                      Can delete pages and manage categories
                      <span className="block text-xs text-muted-foreground">Admins always can. Viewers never can.</span>
                    </span>
                  </label>
                )}
              </fieldset>
              <form
                className="grid content-start gap-1"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await run(() => api(url, "PATCH", { password }), "Password reset")) {
                    setLastReset(password);
                    setPassword("");
                  }
                }}
              >
                <Label className="text-xs" htmlFor={`pw-${user.id}`}>Reset password — type one or generate it, then share it with the user</Label>
                <TempPasswordField id={`pw-${user.id}`} value={password} onChange={(v) => { setPassword(v); setLastReset(null); }} />
                <Button size="sm" type="submit" className="mt-1 justify-self-start" disabled={disabled || password.trim().length < 10}>
                  Reset password
                </Button>
                {lastReset && (
                  <div className="mt-2 rounded-md border border-st-ready/40 bg-st-ready/5 p-3 text-sm" role="status">
                    <p>
                      New password for <span className="font-medium">{user.email}</span>:
                    </p>
                    <div className="mt-1 flex items-center gap-2">
                      <code className="rounded bg-background px-2 py-1 font-mono text-base select-all">{lastReset}</code>
                      <Button type="button" size="sm" variant="outline" onClick={() => copyText(`${user.email}\n${lastReset}`)}>
                        <Copy /> Copy email + password
                      </Button>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">Shown once. The user can change it under My account after signing in.</p>
                  </div>
                )}
              </form>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function NewUser({ stages, run, disabled }: { stages: StageOpt[]; run: (fn: () => Promise<unknown>, msg: string) => Promise<boolean>; disabled: boolean }) {
  const empty = { name: "", email: "", role: "MEMBER" as Role, password: "", stageIds: [] as string[] };
  const [f, setF] = useState(empty);
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Add user</CardTitle>
        <CardDescription>Share the initial password with the user directly; they can change it under My account after signing in.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-3 md:grid-cols-4 md:items-end"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run(() => api("/api/admin/users", "POST", f), "User created")) setF(empty);
          }}
        >
          <div className="grid gap-1">
            <Label className="text-xs" htmlFor="nu-name">Name</Label>
            <Input id="nu-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
          </div>
          <div className="grid gap-1">
            <Label className="text-xs" htmlFor="nu-email">Email</Label>
            <Input id="nu-email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required />
          </div>
          <div className="grid gap-1">
            <Label className="text-xs" htmlFor="nu-role">Role</Label>
            <select id="nu-role" className={selectCls} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>
              <option value="MEMBER">member</option>
              <option value="VIEWER">viewer</option>
              <option value="ADMIN">admin</option>
            </select>
          </div>
          <div className="grid gap-1">
            <Label className="text-xs" htmlFor="nu-pw">Initial password</Label>
            <TempPasswordField id="nu-pw" value={f.password} onChange={(v) => setF({ ...f, password: v })} />
          </div>
          <fieldset className="md:col-span-3">
            <legend className="mb-1 text-xs font-medium">Stages</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {stages.map((s) => (
                <label key={s.id} className="flex items-center gap-1.5 text-sm">
                  <input
                    type="checkbox"
                    className="size-4"
                    checked={f.stageIds.includes(s.id)}
                    onChange={(e) => setF({ ...f, stageIds: e.target.checked ? [...f.stageIds, s.id] : f.stageIds.filter((x) => x !== s.id) })}
                  />
                  {s.name}
                </label>
              ))}
            </div>
          </fieldset>
          <Button type="submit" disabled={disabled || f.password.trim().length < 10}>Create user</Button>
        </form>
      </CardContent>
    </Card>
  );
}
