/** Re-mounts on every navigation, so each screen eases in instead of snapping. */
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return <div className="animate-in fade-in-0 slide-in-from-bottom-1 duration-300 ease-out">{children}</div>;
}
