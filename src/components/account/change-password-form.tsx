"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/password-input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api-client";

export function ChangePasswordForm() {
  const empty = { currentPassword: "", newPassword: "", confirmPassword: "" };
  const [f, setF] = useState(empty);
  const [busy, setBusy] = useState(false);
  const mismatch = f.confirmPassword.length > 0 && f.confirmPassword !== f.newPassword;
  const fields = [
    { key: "currentPassword", label: "Current password", auto: "current-password" },
    { key: "newPassword", label: "New password", auto: "new-password" },
    { key: "confirmPassword", label: "Confirm new password", auto: "new-password" },
  ] as const;
  return (
    <form
      className="grid max-w-sm gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await api("/api/account/password", "POST", f);
          toast.success("Password changed");
          setF(empty);
        } catch (err) {
          toast.error((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {fields.map((x) => (
        <div key={x.key} className="grid gap-1.5">
          <Label htmlFor={x.key}>{x.label}</Label>
          <PasswordInput
            id={x.key}
            autoComplete={x.auto}
            required
            minLength={x.key === "currentPassword" ? 1 : 10}
            value={f[x.key]}
            aria-invalid={x.key === "confirmPassword" && mismatch}
            onChange={(e) => setF({ ...f, [x.key]: e.target.value })}
          />
        </div>
      ))}
      {mismatch && <p className="text-sm text-destructive">Passwords do not match.</p>}
      <Button type="submit" className="justify-self-start" disabled={busy || mismatch}>
        {busy ? "Saving…" : "Change password"}
      </Button>
    </form>
  );
}
