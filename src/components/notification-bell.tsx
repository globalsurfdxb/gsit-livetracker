"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellRing, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface Item {
  id: string;
  title: string;
  body: string | null;
  pageId: string | null;
  read: boolean;
  at: string;
}

/** How often to check for new alerts while the tab is visible. */
const POLL_MS = 15_000;

function timeAgo(iso: string) {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

export function NotificationBell() {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [unread, setUnread] = useState(0);
  const [pulse, setPulse] = useState(false);
  const [desktop, setDesktop] = useState<NotificationPermission | "unsupported">("unsupported");
  const seen = useRef<Set<string> | null>(null);
  const stopped = useRef(false);

  const open = useCallback(
    (pageId: string | null) => {
      if (pageId) router.push(`/pages/${pageId}`);
    },
    [router],
  );

  const load = useCallback(async () => {
    if (stopped.current) return;
    try {
      const data = await api<{ items: Item[]; unread: number }>("/api/notifications");
      setItems(data.items);
      setUnread(data.unread);
      // First load only learns what already exists; later loads announce what is new.
      if (seen.current) {
        const fresh = data.items.filter((n) => !n.read && !seen.current!.has(n.id));
        if (fresh.length) {
          setPulse(true);
          for (const n of fresh.slice(0, 3).reverse()) {
            toast(n.title, {
              description: n.body ?? undefined,
              action: n.pageId ? { label: "Open", onClick: () => open(n.pageId) } : undefined,
            });
            if (document.hidden && "Notification" in window && Notification.permission === "granted") {
              const native = new Notification(n.title, { body: n.body ?? undefined, tag: n.id });
              native.onclick = () => {
                window.focus();
                open(n.pageId);
              };
            }
          }
          if (fresh.length > 3) toast(`${fresh.length - 3} more alerts`, { description: "Open the bell to see them all." });
          // Someone changed a page: refresh whatever is on screen so it shows the new state.
          router.refresh();
        }
      }
      seen.current = new Set(data.items.map((n) => n.id));
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) stopped.current = true;
    }
  }, [open, router]);

  useEffect(() => {
    if ("Notification" in window) setDesktop(Notification.permission);
    void load();
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, POLL_MS);
    const onVisible = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [load]);

  async function markRead(ids?: string[]) {
    if (ids && !ids.length) return;
    setItems((xs) => xs.map((x) => (!ids || ids.includes(x.id) ? { ...x, read: true } : x)));
    setUnread((u) => (ids ? Math.max(0, u - ids.length) : 0));
    await api("/api/notifications/read", "POST", ids ? { ids } : {}).catch(() => undefined);
  }

  async function enableDesktop() {
    const result = await Notification.requestPermission();
    setDesktop(result);
    if (result === "granted") toast.success("Desktop alerts are on");
  }

  return (
    <DropdownMenu onOpenChange={(o) => o && setPulse(false)}>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
            title="Notifications"
          />
        }
      >
        {unread ? <BellRing className={cn(pulse && "animate-[wiggle_0.6s_ease-in-out_2]")} /> : <Bell />}
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 grid min-w-4.5 place-items-center rounded-full bg-destructive px-1 text-[10px] leading-4.5 font-semibold text-white tabular-nums animate-in zoom-in-50">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(22rem,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <span className="text-sm font-medium">Notifications</span>
          {unread > 0 && (
            <button
              type="button"
              className="flex items-center gap-1 text-xs text-primary hover:underline"
              onClick={() => void markRead()}
            >
              <CheckCheck className="size-3.5" /> Mark all read
            </button>
          )}
        </div>
        <DropdownMenuSeparator className="my-0" />
        {items.length ? (
          <div className="max-h-[min(26rem,60vh)] overflow-y-auto p-1">
            {items.map((n) => (
              <DropdownMenuItem
                key={n.id}
                className="items-start gap-2 px-2 py-2"
                onClick={() => {
                  if (!n.read) void markRead([n.id]);
                  open(n.pageId);
                }}
              >
                <span
                  className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-primary")}
                  aria-hidden
                />
                <span className="grid min-w-0 gap-0.5">
                  <span className={cn("text-sm leading-snug whitespace-normal", !n.read && "font-medium")}>{n.title}</span>
                  {n.body && <span className="line-clamp-2 text-xs whitespace-normal text-muted-foreground">{n.body}</span>}
                  <span className="text-xs text-muted-foreground">{timeAgo(n.at)}</span>
                </span>
              </DropdownMenuItem>
            ))}
          </div>
        ) : (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">
            No notifications yet. You&apos;ll be alerted here when a page reaches your stage.
          </p>
        )}
        {desktop === "default" && (
          <>
            <DropdownMenuSeparator className="my-0" />
            <DropdownMenuItem className="justify-center py-2 text-xs text-primary" onClick={() => void enableDesktop()}>
              Turn on desktop alerts
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
