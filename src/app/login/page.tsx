import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { AlertCircle } from "lucide-react";
import { signIn } from "@/auth";
import { getActor } from "@/lib/session";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/password-input";

/** Keep only the path of the callback URL (no open redirects); middleware passes it as a full URL. */
function safeRedirect(callbackUrl?: string) {
  if (!callbackUrl) return "/";
  try {
    const u = new URL(callbackUrl, "http://localhost");
    const path = u.pathname + u.search;
    return path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/login") ? path : "/";
  } catch {
    return "/";
  }
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; callbackUrl?: string }>;
}) {
  if (await getActor()) redirect("/");
  const { error, callbackUrl } = await searchParams;
  const target = safeRedirect(callbackUrl);

  async function login(formData: FormData) {
    "use server";
    try {
      await signIn("credentials", {
        email: String(formData.get("email") ?? "").trim(),
        password: formData.get("password"),
        redirectTo: target,
      });
    } catch (e) {
      if (e instanceof AuthError) {
        redirect(`/login?${new URLSearchParams({ error: "1", callbackUrl: target })}`);
      }
      throw e;
    }
  }

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-background px-4 py-12">
      {/* subtle brand backdrop */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-primary/10 to-transparent" aria-hidden />

      <div className="relative w-full max-w-[400px]">
        <div className="mb-8 flex flex-col items-center text-center">
          <BrandLogo className="h-10 w-auto text-foreground" />
          <p className="mt-4 text-sm font-medium tracking-wide text-muted-foreground uppercase">Website Go-Live Tracker</p>
        </div>

        <div className="rounded-2xl border bg-card p-8 shadow-sm">
          <h1 className="text-xl font-semibold tracking-tight">Sign in to your account</h1>
          <p className="mt-1 text-sm text-muted-foreground">Use your work email (@gs-it.ae or @globalsurf.ae).</p>

          {error && (
            <div className="mt-6 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive" role="alert">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>Incorrect email or password, or the account is inactive.</span>
            </div>
          )}

          <form action={login} className="mt-6 grid gap-5">
            <div className="grid gap-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                placeholder="name@company.ae"
                autoFocus
                required
                className="h-10"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="password">Password</Label>
              <PasswordInput id="password" name="password" autoComplete="current-password" required className="h-10" />
            </div>
            <Button type="submit" className="h-10 w-full text-sm">
              Sign in
            </Button>
          </form>

          <p className="mt-6 border-t pt-5 text-center text-xs leading-relaxed text-muted-foreground">
            Forgot your password? Contact your administrator to reset it.
          </p>
        </div>

        <p className="mt-8 text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} GS IT · gs-it.ae · Internal use only
        </p>
      </div>
    </main>
  );
}
