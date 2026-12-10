"use client";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface Item {
  href: string;
  label: string;
}

/** Thin animated bar under a nav link while its screen is loading. */
function PendingBar() {
  const { pending } = useLinkStatus();
  return pending ? (
    <span className="pointer-events-none absolute inset-x-3 bottom-0 h-0.5 overflow-hidden rounded-full" aria-hidden>
      <span className="block h-full w-2/5 animate-[nav-progress_0.9s_ease-in-out_infinite] rounded-full bg-primary/70" />
    </span>
  ) : null;
}

export function AppNav({ items }: { items: Item[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  return (
    <>
      <nav className="hidden h-full items-stretch gap-1 md:flex" aria-label="Main">
        {items.map((i) => (
          <Link
            key={i.href}
            href={i.href}
            aria-current={isActive(i.href) ? "page" : undefined}
            className={cn(
              "relative flex items-center px-3 text-sm transition-colors",
              isActive(i.href)
                ? "font-medium text-foreground after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {i.label}
            <PendingBar />
          </Link>
        ))}
      </nav>
      <Button variant="ghost" size="icon" className="md:hidden" aria-label="Menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? <X /> : <Menu />}
      </Button>
      {open && (
        <nav className="absolute inset-x-0 top-16 z-40 flex flex-col gap-1 border-b bg-card p-3 shadow-sm animate-in fade-in-0 slide-in-from-top-2 duration-200 md:hidden" aria-label="Main">
          {items.map((i) => (
            <Link
              key={i.href}
              href={i.href}
              onClick={() => setOpen(false)}
              className={cn(
                "rounded-md px-3 py-2 text-sm",
                isActive(i.href) ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {i.label}
            </Link>
          ))}
        </nav>
      )}
    </>
  );
}
