import Link from "next/link";
import { LogOut } from "lucide-react";
import { signOut } from "@/auth";
import { pageActor } from "@/lib/session";
import { AppNav } from "@/components/app-nav";
import { BrandLogo } from "@/components/brand-logo";
import { NotificationBell } from "@/components/notification-bell";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const actor = await pageActor();
  const items = [
    { href: "/", label: "Dashboard" },
    { href: "/pages", label: "Pages" },
    ...(actor.canManageContent ? [{ href: "/categories", label: "Categories" }] : []),
    ...(actor.role === "ADMIN"
      ? [
          { href: "/admin/stages", label: "Stages" },
          { href: "/admin/users", label: "Users" },
          { href: "/admin/import", label: "Import" },
        ]
      : []),
  ];
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur supports-backdrop-filter:bg-card/80">
        <div className="relative mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-3" aria-label="GS IT Go-Live Tracker home">
            <BrandLogo className="h-6 w-auto text-foreground" />
            <span className="hidden h-6 w-px bg-border sm:block" aria-hidden />
            <span className="hidden text-sm font-medium text-muted-foreground sm:block">Go-Live Tracker</span>
          </Link>
          <AppNav items={items} />
          <div className="ml-auto flex items-center gap-1">
            <NotificationBell />
            <ThemeToggle />
            <Link
              href="/account"
              className="flex items-center gap-2 rounded-full py-1 pr-1 pl-1 hover:bg-muted sm:pr-3"
              title="My account"
            >
              <span className="grid size-8 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                {initials(actor.name)}
              </span>
              <span className="hidden leading-tight sm:block">
                <span className="block text-sm font-medium">{actor.name}</span>
                <span className="block text-xs capitalize text-muted-foreground">{actor.role.toLowerCase()}</span>
              </span>
            </Link>
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/login" });
              }}
            >
              <Button variant="ghost" size="icon" type="submit" aria-label="Sign out" title="Sign out">
                <LogOut />
              </Button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">{children}</main>
      <footer className="border-t py-4 text-center text-xs text-muted-foreground">© {new Date().getFullYear()} GS IT · gs-it.ae website go-live tracker</footer>
    </div>
  );
}
