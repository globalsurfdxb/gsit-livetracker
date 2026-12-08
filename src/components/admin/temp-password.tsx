"use client";
import { Copy, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

// No look-alike characters (0/O, 1/l/I) so the password can be read out or typed from a message without mistakes.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

export function generatePassword(length = 14) {
  const bytes = crypto.getRandomValues(new Uint32Array(length));
  const body = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
  return `${body.slice(0, 5)}-${body.slice(5, 10)}-${body.slice(10)}`;
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Copied to clipboard");
  } catch {
    toast.error("Could not copy — select the text and copy it manually");
  }
}

/**
 * Admin-set temporary password: shown in plain text (not a password field) so the admin can see exactly
 * what will be shared, and browsers do not auto-fill or replace it with a suggested password.
 */
export function TempPasswordField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex gap-1">
      <Input
        id={id}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        data-1p-ignore
        data-lpignore="true"
        minLength={10}
        placeholder="At least 10 characters"
        className="font-mono"
      />
      <Button type="button" size="sm" variant="outline" onClick={() => onChange(generatePassword())} title="Generate a strong password">
        <RefreshCw /> Generate
      </Button>
      <Button type="button" size="icon-sm" variant="ghost" disabled={!value} onClick={() => copyText(value)} aria-label="Copy password">
        <Copy />
      </Button>
    </div>
  );
}
